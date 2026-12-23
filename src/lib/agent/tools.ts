import "server-only";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SPARE_ATURAN, hitungBidang, totalM2 } from "@/lib/bidang";
import {
  countPhotos,
  getLaporan1b,
  getOpenFlags,
  getPipelineRows,
  getProject,
  getProjects,
  getSalesTarget,
  getSellPrices,
  getStatusUpdates,
  getSurveys,
} from "@/lib/data";
import {
  CEK_LABEL,
  JENIS_MATERIAL,
  RIWAYAT_HASIL_LABEL,
  SELL_PRICE_KIND_LABEL,
  formatDiskon,
  formatRupiah,
  formatTanggalRiwayat,
  type CekField,
  type RiwayatHasil,
} from "@/lib/katalog";
import { PHOTO_CATEGORIES } from "@/lib/photo-category";
import {
  BULAN_PENDEK,
  SALES_BUCKETS,
  computeLaporan3,
  computeLaporan3b,
  currentYearJakarta,
  formatPersen,
  formatRp,
  formatTanggalId,
  normalizeLaporan1b,
  sortPipelineRows,
} from "@/lib/pipeline";
import { TEAM_LABEL } from "@/lib/roles";
import { matchesQuery, normalize } from "@/lib/search";
import { itemNames, stageLabel } from "@/lib/stages";
import {
  SURVEY_STATUS_LABEL,
  formatCm,
  formatM2,
  formatTanggal,
  type BidangDb,
  type SurveyDb,
  type SurveyStatus,
} from "@/lib/survey";
import {
  STATUS_LABEL,
  type Material,
  type MaterialHistoryItem,
  type MaterialPrice,
  type ProjectStatus,
  type SalesBucket,
} from "@/lib/types";
import { updateHeadline } from "@/lib/updates";
import { logToolCall } from "./audit";
import type { AgentAuthContext } from "./auth";
import {
  allowedTools,
  canUseTool,
  flattenText,
  formatLines,
  parseDateRange,
  type AgentToolName,
} from "./helpers";

const READ_ONLY_ANNOTATIONS: ToolAnnotations = {
  readOnlyHint: true,
  openWorldHint: false,
};

type ToolExecutionOutcome = {
  result: CallToolResult;
  summary: string;
  isError?: boolean;
};

function okResult(text: string, summary: string): ToolExecutionOutcome {
  return {
    result: { content: [{ type: "text", text }] },
    summary,
  };
}

function errResult(message: string, summary?: string): ToolExecutionOutcome {
  return {
    result: { content: [{ type: "text", text: message }], isError: true },
    summary: summary ?? message,
    isError: true,
  };
}

async function runAuditedTool(
  ctx: AgentAuthContext,
  toolName: AgentToolName,
  args: unknown,
  handler: () => Promise<ToolExecutionOutcome>,
): Promise<CallToolResult> {
  if (!canUseTool(ctx.access, toolName)) {
    const msg = `Akses ditolak untuk tool '${toolName}'.`;
    await logToolCall({
      profileId: ctx.profile.id,
      tool: toolName,
      args,
      status: "denied",
      resultSummary: msg,
    });
    return { content: [{ type: "text", text: msg }], isError: true };
  }

  try {
    const outcome = await handler();
    await logToolCall({
      profileId: ctx.profile.id,
      tool: toolName,
      args,
      status: outcome.isError ? "error" : "ok",
      resultSummary: outcome.summary,
    });
    return outcome.result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logToolCall({
      profileId: ctx.profile.id,
      tool: toolName,
      args,
      status: "error",
      resultSummary: message,
    });
    return {
      content: [{ type: "text", text: `Gagal menjalankan ${toolName}: ${message}` }],
      isError: true,
    };
  }
}

async function fetchProfileNamesMap(
  supabase: SupabaseClient,
  ids: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const { data } = await supabase.from("profiles").select("id, full_name").in("id", unique);
  return new Map((data ?? []).map((p) => [p.id as string, (p.full_name as string) || "—"]));
}

// ---------------------------------------------------------------------------
// Implementasi tiap tool (semua query memakai ctx.supabase / RLS user)
// ---------------------------------------------------------------------------

async function handleCariProject(
  ctx: AgentAuthContext,
  args: { q?: string; status?: ProjectStatus },
): Promise<ToolExecutionOutcome> {
  const all = await getProjects(ctx.supabase);
  const spvMap = await fetchProfileNamesMap(
    ctx.supabase,
    all.flatMap((p) => p.spv_ids),
  );

  const query = (args.q ?? "").trim();
  const filtered = all.filter((p) => {
    if (args.status && p.status !== args.status) return false;
    if (!query) return true;
    const spvNames = p.spv_ids.map((id) => spvMap.get(id) ?? "").join(" ");
    const hay = normalize(
      [
        p.name,
        p.client_name,
        p.city,
        p.address,
        p.quo_no,
        p.ro_no,
        p.public_title,
        p.notes,
        p.stage ? stageLabel(p.stage, undefined, p.stage_partial) : "",
        spvNames,
      ]
        .filter(Boolean)
        .join(" "),
    );
    return matchesQuery(hay, query);
  });

  if (filtered.length === 0) {
    return okResult("Tidak ada project yang cocok.", "0 project");
  }

  const maxItems = 48;
  const shown = filtered.slice(0, maxItems);
  const lines: string[] = [`Ditemukan ${filtered.length} project:`];
  for (const p of shown) {
    const spvs = p.spv_ids.map((id) => spvMap.get(id) ?? id).join(", ") || "—";
    const stage = p.stage ? stageLabel(p.stage, undefined, p.stage_partial) : "—";
    const install = p.install_date
      ? `${p.install_date} (${p.install_confirmed ? "pasti" : "tentatif"})`
      : "—";
    lines.push(
      `- **${flattenText(p.name, 80)}** (\`${p.id}\`) | Klien: ${flattenText(p.client_name, 50) || "—"} | Kota: ${flattenText(p.city, 40) || "—"} | ${STATUS_LABEL[p.status]} ${p.progress}% (${flattenText(stage, 50)}) | SPV: ${flattenText(spvs, 50)} | QUO: ${flattenText(p.quo_no, 40) || "—"} | RO: ${flattenText(p.ro_no, 40) || "—"} | Pasang: ${install}`,
    );
  }

  const text = formatLines(lines, 50, {
    itemTotal: filtered.length,
    itemShown: shown.length,
  });
  return okResult(text, `${filtered.length} project`);
}

async function handleDetailProject(
  ctx: AgentAuthContext,
  args: { id: string },
): Promise<ToolExecutionOutcome> {
  if (!z.uuid().safeParse(args.id).success) {
    return errResult("ID project tidak valid (harus UUID).");
  }

  const project = await getProject(args.id, ctx.supabase);
  if (!project) {
    return okResult("Project tidak ditemukan.", "tidak ditemukan");
  }

  const [updates, flags, spvMap, totalPhotos, ...catCounts] = await Promise.all([
    getStatusUpdates(project.id, 5, ctx.supabase),
    getOpenFlags({ projectId: project.id }, ctx.supabase),
    fetchProfileNamesMap(ctx.supabase, project.spv_ids),
    countPhotos({ projectId: project.id }, ctx.supabase),
    ...PHOTO_CATEGORIES.map((c) =>
      countPhotos({ projectId: project.id, categories: [c.key] }, ctx.supabase),
    ),
  ]);

  const spvs = project.spv_ids.map((id) => spvMap.get(id) ?? id).join(", ") || "—";
  const stage = project.stage ? stageLabel(project.stage, undefined, project.stage_partial) : "—";
  const items = itemNames(project);
  const itemText =
    (items.length > 0 ? items.join(", ") : "Belum diset") +
    (project.premium_material ? " · material premium" : "");
  const install = project.install_date
    ? `${project.install_date} (${project.install_confirmed ? "pasti" : "tentatif"})`
    : "—";

  const categorizedSum = catCounts.reduce((acc, n) => acc + n, 0);
  const uncategorized = Math.max(0, totalPhotos - categorizedSum);
  const fotoParts = PHOTO_CATEGORIES.map((c, idx) => `${c.label}: ${catCounts[idx]}`);
  if (uncategorized > 0) fotoParts.push(`Tanpa kategori: ${uncategorized}`);

  const lines: string[] = [
    `# ${flattenText(project.name, 100)} (\`${project.id}\`)`,
    `Status: ${STATUS_LABEL[project.status]} · Progress: ${project.progress}% · Tahap: ${flattenText(stage, 80)}`,
    `Klien: ${flattenText(project.client_name, 80) || "—"} | Kota: ${flattenText(project.city, 50) || "—"} | Alamat: ${flattenText(project.address, 120) || "—"}`,
    `SPV: ${flattenText(spvs, 80)} | QUO: ${flattenText(project.quo_no, 60) || "—"} | RO: ${flattenText(project.ro_no, 60) || "—"} | Rencana pasang: ${install}`,
    `Item: ${flattenText(itemText, 140)}`,
    `Foto (total ${totalPhotos}): ${fotoParts.join(", ")}`,
  ];
  if (project.notes) {
    lines.push(`Catatan: ${flattenText(project.notes, 160)}`);
  }

  lines.push(`Flag terbuka (${flags.length}):`);
  if (flags.length === 0) {
    lines.push("- Tidak ada flag terbuka.");
  } else {
    for (const f of flags.slice(0, 8)) {
      lines.push(`- [${f.target_type}] ${flattenText(f.reason, 120)}`);
    }
    if (flags.length > 8) {
      lines.push(`- … (+${flags.length - 8} flag lagi)`);
    }
  }

  lines.push(`Update status terakhir (${updates.length}):`);
  if (updates.length === 0) {
    lines.push("- Belum ada update status.");
  } else {
    const pasangNo = new Map<string, number>();
    [...updates]
      .reverse()
      .filter((u) => u.stage === "pasang")
      .forEach((u, i) => pasangNo.set(u.id, i + 1));
    for (const u of updates) {
      const tgl = u.created_at.slice(0, 10);
      const author = u.author?.full_name ?? "—";
      const headline = updateHeadline(u, pasangNo.get(u.id));
      const parts = [headline, flattenText(u.note, 100)].filter(Boolean).join(" — ");
      lines.push(`- ${tgl} (${flattenText(author, 40)}): ${parts || "—"}`);
    }
  }

  return okResult(formatLines(lines, 50), `detail project ${project.name}`);
}

async function handleJadwalPasang(
  ctx: AgentAuthContext,
  args: { dari: string; sampai: string },
): Promise<ToolExecutionOutcome> {
  const range = parseDateRange(args.dari, args.sampai);
  if ("error" in range) {
    return errResult(range.error);
  }

  const { data, error } = await ctx.supabase
    .from("projects")
    .select("id, name, client_name, city, status, install_date, install_confirmed, spv_ids, quo_no, ro_no")
    .gte("install_date", range.dari)
    .lte("install_date", range.sampai)
    .order("install_date", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat jadwal pasang: ${error.message}`);
  }

  const rows = (data ?? []) as {
    id: string;
    name: string;
    client_name: string | null;
    city: string | null;
    status: ProjectStatus;
    install_date: string;
    install_confirmed: boolean;
    spv_ids: string[];
    quo_no: string | null;
    ro_no: string | null;
  }[];

  if (rows.length === 0) {
    return okResult(`Tidak ada jadwal pasang pada ${range.dari} s.d. ${range.sampai}.`, "0 jadwal");
  }

  const spvMap = await fetchProfileNamesMap(
    ctx.supabase,
    rows.flatMap((r) => r.spv_ids ?? []),
  );

  const lines: string[] = [`Jadwal pasang ${range.dari} s.d. ${range.sampai} (${rows.length} project):`];
  const shown = rows.slice(0, 48);
  for (const r of shown) {
    const spvs = (r.spv_ids ?? []).map((id) => spvMap.get(id) ?? id).join(", ") || "—";
    const kepastian = r.install_confirmed ? "pasti" : "tentatif";
    lines.push(
      `- ${r.install_date} [${kepastian}] | **${flattenText(r.name, 70)}** (\`${r.id}\`) | Klien: ${flattenText(r.client_name, 50) || "—"} | Kota: ${flattenText(r.city, 40) || "—"} | ${STATUS_LABEL[r.status]} | SPV: ${flattenText(spvs, 50)} | QUO: ${flattenText(r.quo_no, 30) || "—"} | RO: ${flattenText(r.ro_no, 30) || "—"}`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: rows.length, itemShown: shown.length }),
    `${rows.length} jadwal`,
  );
}

async function handleListSurvey(
  ctx: AgentAuthContext,
  args: { status?: SurveyStatus },
): Promise<ToolExecutionOutcome> {
  const surveys = await getSurveys(args.status ?? null, ctx.supabase);
  if (surveys.length === 0) {
    return okResult("Tidak ada survey yang ditemukan.", "0 survey");
  }

  const ids = surveys.map((s) => s.id);
  const { data: highRows, error: highErr } = await ctx.supabase
    .from("survey_bidang")
    .select("survey_id")
    .in("survey_id", ids)
    .eq("tinggi_lebih_3m", true);
  if (highErr) {
    throw new Error(`Gagal mengecek bidang > 3 m: ${highErr.message}`);
  }
  const hasHighSet = new Set((highRows ?? []).map((r) => r.survey_id as string));

  const lines: string[] = [`Daftar survey (${surveys.length}):`];
  const shown = surveys.slice(0, 48);
  for (const s of shown) {
    const spv = s.spv_nama || s.spv?.full_name || "—";
    const ada3m = hasHighSet.has(s.id) ? "ya (>3m)" : "tidak";
    const quo = s.quo_no ? ` | QUO: ${flattenText(s.quo_no, 40)}` : "";
    lines.push(
      `- ${formatTanggal(s.tanggal)} [${SURVEY_STATUS_LABEL[s.status]}] **${flattenText(s.proyek, 80)}** (\`${s.id}\`) | SPV: ${flattenText(spv, 40)} | ${s.jumlah_bidang} bidang · ${formatM2(s.total_m2)} m² | >3m: ${ada3m}${quo}`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: surveys.length, itemShown: shown.length }),
    `${surveys.length} survey`,
  );
}

async function handleDetailSurvey(
  ctx: AgentAuthContext,
  args: { id: string },
): Promise<ToolExecutionOutcome> {
  if (!z.uuid().safeParse(args.id).success) {
    return errResult("ID survey tidak valid (harus UUID).");
  }

  const { data: surveyRow, error: surveyErr } = await ctx.supabase
    .from("surveys")
    .select(
      "id, project_id, status, quo_no, tanggal, spv_id, spv_nama, proyek, consultant, lokasi, akses_lantai, akses_lift, akses_jam_kerja, catatan_umum, jumlah_bidang, total_m2, spv:profiles!surveys_spv_id_fkey(full_name), project:projects(id, name)",
    )
    .eq("id", args.id)
    .maybeSingle();
  if (surveyErr) {
    throw new Error(`Gagal memuat detail survey: ${surveyErr.message}`);
  }
  if (!surveyRow) {
    return okResult("Survey tidak ditemukan.", "tidak ditemukan");
  }

  const { data: bidangData, error: bidangErr } = await ctx.supabase
    .from("survey_bidang")
    .select(
      "id, urut, nama, lebar_cm, tinggi_cm, sisi, kondisi, kondisi_lain, tinggi_lebih_3m, catatan, spare_lebar_cm, spare_tinggi_cm, spare_kurang, m2_per_sisi, m2_total",
    )
    .eq("survey_id", args.id)
    .order("urut");
  if (bidangErr) {
    throw new Error(`Gagal memuat bidang survey: ${bidangErr.message}`);
  }

  const bidangRows = ((bidangData ?? []) as unknown as BidangDb[]).map((b) => ({
    ...b,
    lebar_cm: Number(b.lebar_cm),
    tinggi_cm: Number(b.tinggi_cm),
    m2_per_sisi: Number(b.m2_per_sisi),
    m2_total: Number(b.m2_total),
  }));

  const photoCountByBidang = new Map<string, number>();
  let totalFotos = 0;
  if (bidangRows.length > 0) {
    const { data: photoRows, error: photoErr } = await ctx.supabase
      .from("survey_photos")
      .select("bidang_id")
      .in(
        "bidang_id",
        bidangRows.map((b) => b.id),
      );
    if (photoErr) {
      throw new Error(`Gagal memuat jumlah foto survey: ${photoErr.message}`);
    }
    for (const p of photoRows ?? []) {
      const bid = p.bidang_id as string;
      photoCountByBidang.set(bid, (photoCountByBidang.get(bid) ?? 0) + 1);
      totalFotos += 1;
    }
  }

  const s = surveyRow as unknown as SurveyDb & {
    spv: { full_name: string } | null;
    project: { id: string; name: string } | null;
  };
  const spv = s.spv_nama || s.spv?.full_name || "—";
  const aksesParts = [
    s.akses_lantai ? `Lantai: ${flattenText(s.akses_lantai, 40)}` : null,
    s.akses_lift ? `Lift: ${s.akses_lift}` : null,
    s.akses_jam_kerja ? `Jam kerja: ${flattenText(s.akses_jam_kerja, 50)}` : null,
  ].filter(Boolean);

  const lines: string[] = [
    `# Survey: ${flattenText(s.proyek, 100)} (\`${s.id}\`)`,
    `Status: ${SURVEY_STATUS_LABEL[s.status]} | Tanggal: ${formatTanggal(s.tanggal)} | SPV: ${flattenText(spv, 60)} | QUO: ${flattenText(s.quo_no, 40) || "—"}`,
    `Consultant: ${flattenText(s.consultant, 60) || "—"} | Lokasi: ${flattenText(s.lokasi, 100) || "—"} | Project: ${s.project ? flattenText(s.project.name, 60) : "—"}`,
    `Akses: ${aksesParts.join(" · ") || "—"} | Total: ${bidangRows.length} bidang · ${formatM2(s.total_m2)} m² · ${totalFotos} foto`,
  ];
  if (s.catatan_umum) {
    lines.push(`Catatan umum: ${flattenText(s.catatan_umum, 160)}`);
  }

  if (bidangRows.length === 0) {
    lines.push("Belum ada bidang.");
  } else {
    lines.push("Bidang:");
    for (const b of bidangRows) {
      const kondisiList: string[] = [...(b.kondisi ?? [])];
      if (b.kondisi_lain) kondisiList.push(`Lainnya: ${flattenText(b.kondisi_lain, 40)}`);
      const spareFlag = b.spare_kurang ? " [spare <6cm]" : "";
      const nFoto = photoCountByBidang.get(b.id) ?? 0;
      const cat = b.catatan ? ` | Catatan: ${flattenText(b.catatan, 80)}` : "";
      lines.push(
        `${b.urut}. **${flattenText(b.nama, 50)}**: ${formatCm(b.lebar_cm)}×${formatCm(b.tinggi_cm)} cm → spare ${b.spare_lebar_cm}×${b.spare_tinggi_cm} cm${spareFlag} | ${formatM2(b.m2_per_sisi)} m²/sisi × ${b.sisi} sisi = ${formatM2(b.m2_total)} m² | Kondisi: ${kondisiList.join(", ") || "—"} | >3m: ${b.tinggi_lebih_3m ? "ya" : "tidak"} | Foto: ${nFoto}${cat}`,
      );
    }
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: bidangRows.length, itemShown: Math.min(bidangRows.length, 44) }),
    `survey ${s.proyek} (${bidangRows.length} bidang)`,
  );
}

function handleHitungBidang(args: {
  bidang: { lebar_cm: number; tinggi_cm: number; sisi?: number }[];
}): ToolExecutionOutcome {
  const inputs = args.bidang.map((b) => ({
    lebarCm: b.lebar_cm,
    tinggiCm: b.tinggi_cm,
    sisi: b.sisi ?? 1,
  }));
  const results = inputs.map((b) => hitungBidang(b));
  const total = totalM2(inputs);

  const lines: string[] = [
    `Aturan: ${SPARE_ATURAN}`,
    `Total ${results.length} bidang: **${formatM2(total)} m²**`,
  ];
  results.forEach((r, idx) => {
    const inp = args.bidang[idx];
    const flag = r.spareKurang ? " [⚠ spare <6cm]" : "";
    lines.push(
      `${idx + 1}. ${formatCm(inp.lebar_cm)}×${formatCm(inp.tinggi_cm)} cm → spare ${r.spareLebarCm}×${r.spareTinggiCm} cm${flag} | ${formatM2(r.m2PerSisi)} m²/sisi × ${r.sisi} sisi = **${formatM2(r.m2Total)} m²**`,
    );
  });

  return okResult(
    formatLines(lines, 50, { itemTotal: results.length, itemShown: Math.min(results.length, 47) }),
    `${results.length} bidang, total ${formatM2(total)} m²`,
  );
}

async function handleCariMaterial(
  ctx: AgentAuthContext,
  args: { q?: string; jenis?: (typeof JENIS_MATERIAL)[number] },
): Promise<ToolExecutionOutcome> {
  let q = ctx.supabase
    .from("materials")
    .select("id, slug, kode, nama, jenis, finish, lebar, cocok, catatan, cek, urut, aktif")
    .eq("aktif", true)
    .order("urut")
    .order("kode");

  if (args.jenis) {
    q = q.eq("jenis", args.jenis);
  }

  const { data, error } = await q;
  if (error) {
    throw new Error(`Gagal memuat katalog material: ${error.message}`);
  }

  const rows = (data ?? []) as Pick<
    Material,
    "id" | "slug" | "kode" | "nama" | "jenis" | "finish" | "lebar" | "cocok" | "catatan" | "cek" | "urut" | "aktif"
  >[];

  const query = (args.q ?? "").trim();
  const filtered = query
    ? rows.filter((m) => {
        const hay = normalize(
          [m.slug, m.kode, m.nama, m.jenis, m.finish, m.lebar, m.cocok, m.catatan].filter(Boolean).join(" "),
        );
        return matchesQuery(hay, query);
      })
    : rows;

  if (filtered.length === 0) {
    return okResult("Tidak ada material aktif yang cocok.", "0 material");
  }

  const lines: string[] = [`Ditemukan ${filtered.length} material aktif:`];
  const shown = filtered.slice(0, 48);
  for (const m of shown) {
    const cekText =
      m.cek && m.cek.length > 0
        ? ` | Perlu dicek: ${m.cek.map((c: CekField) => CEK_LABEL[c] ?? c).join(", ")}`
        : "";
    lines.push(
      `- **${flattenText(m.kode, 40)}** (\`${m.slug}\`) ${flattenText(m.nama, 60) || ""} | Jenis: ${m.jenis ?? "—"} | Finish: ${flattenText(m.finish, 40) || "—"} | Lebar: ${flattenText(m.lebar, 30) || "—"} | Cocok: ${flattenText(m.cocok, 60) || "—"} | Catatan: ${flattenText(m.catatan, 80) || "—"}${cekText}`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: filtered.length, itemShown: shown.length }),
    `${filtered.length} material`,
  );
}

async function handleRiwayatMaterial(
  ctx: AgentAuthContext,
  args: { slug: string },
): Promise<ToolExecutionOutcome> {
  const slug = args.slug.trim();
  const { data: mat, error: matErr } = await ctx.supabase
    .from("materials")
    .select("id, slug, kode, nama")
    .eq("slug", slug)
    .maybeSingle();
  if (matErr) {
    throw new Error(`Gagal mencari material: ${matErr.message}`);
  }
  if (!mat) {
    return okResult(`Material dengan slug '${slug}' tidak ditemukan.`, "tidak ditemukan");
  }

  const { data: historyData, error: histErr } = await ctx.supabase
    .from("material_history")
    .select("id, tipe, tanggal, tanggal_presisi, ro_no, proyek, varian, ukuran, hasil, catatan, perlu_cek")
    .eq("material_id", mat.id)
    .order("tanggal", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (histErr) {
    throw new Error(`Gagal memuat riwayat material: ${histErr.message}`);
  }

  const history = (historyData ?? []) as Pick<
    MaterialHistoryItem,
    "id" | "tipe" | "tanggal" | "tanggal_presisi" | "ro_no" | "proyek" | "varian" | "ukuran" | "hasil" | "catatan" | "perlu_cek"
  >[];

  if (history.length === 0) {
    return okResult(`Belum ada riwayat untuk ${mat.kode} (\`${mat.slug}\`).`, "0 riwayat");
  }

  const lines: string[] = [
    `Riwayat ${flattenText(mat.kode, 40)} ${flattenText(mat.nama, 60)} (\`${mat.slug}\`, ${history.length} entri):`,
  ];
  const shown = history.slice(0, 48);
  for (const r of shown) {
    const tgl = formatTanggalRiwayat(r.tanggal, r.tanggal_presisi);
    const hasil = RIWAYAT_HASIL_LABEL[r.hasil as RiwayatHasil] ?? r.hasil;
    const cek = r.perlu_cek ? " [perlu cek]" : "";
    const cat = r.catatan ? ` | ${flattenText(r.catatan, 60)}` : "";
    lines.push(
      `- ${tgl} | ${r.tipe} | RO: ${flattenText(r.ro_no, 35) || "—"} | Proyek: ${flattenText(r.proyek, 60) || "—"} | Varian: ${flattenText(r.varian, 40) || "—"} | Ukuran: ${flattenText(r.ukuran, 30) || "—"} | Hasil: ${hasil}${cek}${cat}`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: history.length, itemShown: shown.length }),
    `${history.length} riwayat`,
  );
}

async function handleHargaModal(
  ctx: AgentAuthContext,
  args: { slug: string },
): Promise<ToolExecutionOutcome> {
  const slug = args.slug.trim();
  const { data: mat, error: matErr } = await ctx.supabase
    .from("materials")
    .select("id, slug, kode, nama")
    .eq("slug", slug)
    .maybeSingle();
  if (matErr) {
    throw new Error(`Gagal mencari material: ${matErr.message}`);
  }
  if (!mat) {
    return okResult(`Material dengan slug '${slug}' tidak ditemukan.`, "tidak ditemukan");
  }

  const { data: priceData, error: priceErr } = await ctx.supabase
    .from("material_prices")
    .select("id, urut, label, nilai_teks, sumber, updated_at")
    .eq("material_id", mat.id)
    .order("urut")
    .order("id");
  if (priceErr) {
    throw new Error(`Gagal memuat harga modal: ${priceErr.message}`);
  }

  const prices = (priceData ?? []) as Pick<
    MaterialPrice,
    "id" | "urut" | "label" | "nilai_teks" | "sumber" | "updated_at"
  >[];

  if (prices.length === 0) {
    return okResult(`Belum ada catatan harga modal untuk ${mat.kode} (\`${mat.slug}\`).`, "0 harga modal");
  }

  const lines: string[] = [
    `Harga modal/supplier ${flattenText(mat.kode, 40)} ${flattenText(mat.nama, 60)} (\`${mat.slug}\`):`,
  ];
  const shown = prices.slice(0, 48);
  for (const p of shown) {
    lines.push(
      `- **${flattenText(p.label, 80)}**: ${p.nilai_teks} | Sumber: ${flattenText(p.sumber, 80) || "—"}`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: prices.length, itemShown: shown.length }),
    `${prices.length} harga modal`,
  );
}

async function handleHargaJual(ctx: AgentAuthContext): Promise<ToolExecutionOutcome> {
  const all = await getSellPrices(ctx.supabase);
  const active = all.filter((item) => item.aktif);
  if (active.length === 0) {
    return okResult("Belum ada harga jual aktif.", "0 harga jual");
  }

  const lines: string[] = [`Daftar harga jual & instalasi aktif (DPP, ${active.length} item):`];
  const shown = active.slice(0, 48);
  for (const p of shown) {
    const kindLabel = SELL_PRICE_KIND_LABEL[p.kind];
    const matRef = p.material ? ` (${p.material.kode})` : "";
    const diskon = p.diskon_persen > 0 ? ` | Diskon: ${formatDiskon(p.diskon_persen)}` : "";
    const minCharge =
      p.min_charge !== null && p.min_charge > 0 ? ` | Min charge: ${formatRupiah(p.min_charge)}` : "";
    const cat = p.catatan ? ` | ${flattenText(p.catatan, 60)}` : "";
    lines.push(
      `- [${kindLabel}] **${flattenText(p.label, 60)}**${matRef}: ${formatRupiah(p.harga)}/${p.satuan}${diskon}${minCharge}${cat}`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: active.length, itemShown: shown.length }),
    `${active.length} harga jual`,
  );
}

async function handleCariPenawaran(
  ctx: AgentAuthContext,
  args: {
    q?: string;
    status?: "Aktif" | "Diproses" | "Batal/Lost" | "Direvisi";
    sales?: SalesBucket;
  },
): Promise<ToolExecutionOutcome> {
  const rows = await getPipelineRows(ctx.supabase);
  const query = (args.q ?? "").trim();

  const filtered = rows.filter((r) => {
    if (args.status && r.status !== args.status) return false;
    if (args.sales && r.sales !== args.sales) return false;
    if (query) {
      const hay = normalize(
        [r.klien, r.project_name, r.quo_no, r.consultant_eff, r.legacy_id]
          .filter(Boolean)
          .join(" "),
      );
      if (!matchesQuery(hay, query)) return false;
    }
    return true;
  });

  const sorted = sortPipelineRows(filtered, args.status === "Aktif" ? "aktif" : "semua");

  if (sorted.length === 0) {
    return okResult("Tidak ada penawaran yang cocok.", "0 penawaran");
  }

  const lines: string[] = [`Ditemukan ${sorted.length} baris pipeline (nilai DPP):`];
  const shown = sorted.slice(0, 48);
  for (const r of shown) {
    const hari = r.hari_diam !== null ? `${r.hari_diam}h` : "—";
    const quoDate = r.quo_date ? formatTanggalId(r.quo_date) : "—";
    lines.push(
      `- [${r.status} | diam ${hari}] **${flattenText(r.klien, 60)}** — ${flattenText(r.project_name, 70) || "—"} | QUO: ${flattenText(r.quo_no, 30) || "—"} (${quoDate}) | ${formatRp(r.quo_value)} | ${r.sales} (${r.pic})`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: sorted.length, itemShown: shown.length }),
    `${sorted.length} penawaran`,
  );
}

async function handleRingkasanPipeline(
  ctx: AgentAuthContext,
  args: { tahun?: number },
): Promise<ToolExecutionOutcome> {
  const year = args.tahun ?? currentYearJakarta();
  const [laporan1bRows, pipelineRows, monthlyTarget] = await Promise.all([
    getLaporan1b(year, ctx.supabase),
    getPipelineRows(ctx.supabase),
    getSalesTarget(year, ctx.supabase),
  ]);

  const l1b = normalizeLaporan1b(laporan1bRows, year);
  const l3 = computeLaporan3(pipelineRows, year);
  const l3b = computeLaporan3b(pipelineRows, year);

  const lines: string[] = [
    `# Ringkasan Pipeline ${year} (DPP, tanpa PPN)`,
    `Total Penawaran (Quo Date ${year}): ${l1b.total.penawaran} | Diproses: ${l1b.total.diproses} | Batal/Lost: ${l1b.total.batal_lost} | Terbuka: ${l1b.total.terbuka} | % Berhasil: ${formatPersen(l1b.total.pct_berhasil)}`,
    `Nilai Terbuka: ${formatRp(l1b.total.nilai_terbuka)} | Nilai Batal/Lost: ${formatRp(l1b.total.nilai_batal_lost)}${monthlyTarget !== null ? ` | Target/bulan: ${formatRp(monthlyTarget)}` : ""}`,
    "",
    `Diproses ${year} per Sales (periode Tgl SO, fallback Quo Date):`,
  ];

  for (const s of SALES_BUCKETS) {
    const cell = l3.total.bySales[s];
    lines.push(`- ${s}: ${cell.jml} deal · ${formatRp(cell.nilai)}`);
  }
  lines.push(`- Total: ${l3.total.total.jml} deal · ${formatRp(l3.total.total.nilai)}`);

  lines.push("");
  lines.push(`Hasil Penawaran ${year} per Sales (Quo Date ${year}, tanpa revisi):`);
  for (const row of l3b.rows) {
    lines.push(
      `- ${row.sales}: ${row.penawaran} penawaran | Diproses: ${row.diproses} | Batal: ${row.batalLost} | Terbuka: ${row.terbuka} | % Berhasil: ${formatPersen(row.pctBerhasil)}`,
    );
  }

  lines.push("");
  lines.push(`Bulanan 1b (${year}):`);
  for (const m of l1b.months) {
    lines.push(
      `- ${BULAN_PENDEK[m.month - 1]}: ${m.penawaran} penawaran | ${m.diproses} diproses | ${m.batal_lost} lost | ${m.terbuka} terbuka (${formatPersen(m.pct_berhasil)})`,
    );
  }

  return okResult(formatLines(lines, 50), `ringkasan pipeline ${year}`);
}

async function handlePerluFollowup(
  ctx: AgentAuthContext,
  args: { sales?: SalesBucket },
): Promise<ToolExecutionOutcome> {
  const rows = await getPipelineRows(ctx.supabase);
  const filtered = rows.filter((r) => {
    if (r.status !== "Aktif") return false;
    if (r.hari_diam === null || r.hari_diam < 16 || r.hari_diam > 45) return false;
    if (args.sales && r.sales !== args.sales) return false;
    return true;
  });

  const sorted = sortPipelineRows(filtered, "perlu_fu");

  if (sorted.length === 0) {
    return okResult("Tidak ada penawaran Aktif yang perlu follow-up (hari diam 16–45).", "0 perlu FU");
  }

  const lines: string[] = [`Perlu follow-up (${sorted.length} baris Aktif, hari diam 16–45, urut terlama):`];
  const shown = sorted.slice(0, 48);
  for (const r of shown) {
    const warna = r.idle === "merah" ? "merah" : "kuning";
    const lastFu = r.last_fu ? formatTanggalId(r.last_fu) : "—";
    lines.push(
      `- **${r.hari_diam} hari** (${warna}) | **${flattenText(r.klien, 60)}** — ${flattenText(r.project_name, 65) || "—"} | QUO: ${flattenText(r.quo_no, 30) || "—"} | ${formatRp(r.quo_value)} | ${r.sales} (${r.pic}) | Last FU: ${lastFu}`,
    );
  }

  return okResult(
    formatLines(lines, 50, { itemTotal: sorted.length, itemShown: shown.length }),
    `${sorted.length} perlu FU`,
  );
}

function handleSiapaSaya(ctx: AgentAuthContext): ToolExecutionOutcome {
  const tools = allowedTools(ctx.access);
  const teamsText =
    ctx.profile.teams.length > 0
      ? ctx.profile.teams.map((t) => `${TEAM_LABEL[t]} (${t})`).join(", ")
      : "—";
  const lines = [
    `Nama: ${ctx.profile.full_name || "—"}`,
    `Email: ${ctx.email}`,
    `Role: ${ctx.profile.role === "admin" ? "admin (superuser)" : "spv (user)"}`,
    `Tim: ${teamsText}`,
    `Tool tersedia (${tools.length}): ${tools.join(", ")}`,
  ];
  return okResult(formatLines(lines, 50), `profil ${ctx.profile.full_name || ctx.email}`);
}

// ---------------------------------------------------------------------------
// Registrasi ke McpServer (difilter per peran sebelum didaftarkan)
// ---------------------------------------------------------------------------

/** Daftarkan hanya tool yang diizinkan oleh peran user ke instance McpServer. */
export function registerAgentTools(server: McpServer, ctx: AgentAuthContext): void {
  const allowed = new Set<AgentToolName>(allowedTools(ctx.access));

  if (allowed.has("cari_project")) {
    server.registerTool(
      "cari_project",
      {
        title: "Cari Project",
        description: "Cari daftar project Sekata berdasarkan kata kunci atau status (tanpa nilai uang).",
        inputSchema: {
          q: z.string().trim().max(200).optional().describe("Kata kunci nama project, klien, kota, SPV, atau nomor QUO/RO"),
          status: z.enum(["pending", "ongoing", "done"]).optional().describe("Filter status project: pending, ongoing, atau done"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "cari_project", args, () => handleCariProject(ctx, args)),
    );
  }

  if (allowed.has("detail_project")) {
    server.registerTool(
      "detail_project",
      {
        title: "Detail Project",
        description: "Lihat detail satu project: item, 5 update status terakhir, jumlah foto per kategori, dan flag terbuka.",
        inputSchema: {
          id: z.string().trim().describe("UUID project"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "detail_project", args, () => handleDetailProject(ctx, args)),
    );
  }

  if (allowed.has("jadwal_pasang")) {
    server.registerTool(
      "jadwal_pasang",
      {
        title: "Jadwal Pasang",
        description: "Lihat jadwal pemasangan project dalam rentang tanggal (YYYY-MM-DD), termasuk status pasti atau tentatif.",
        inputSchema: {
          dari: z.string().trim().describe("Tanggal awal (YYYY-MM-DD)"),
          sampai: z.string().trim().describe("Tanggal akhir (YYYY-MM-DD)"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "jadwal_pasang", args, () => handleJadwalPasang(ctx, args)),
    );
  }

  if (allowed.has("list_survey")) {
    server.registerTool(
      "list_survey",
      {
        title: "Daftar Survey",
        description: "Daftar survey lapangan (status baru/dibaca/quo): proyek, tanggal, SPV, total m², jumlah bidang, dan tanda bidang > 3 m.",
        inputSchema: {
          status: z.enum(["baru", "dibaca", "quo"]).optional().describe("Filter status survey: baru, dibaca, atau quo"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "list_survey", args, () => handleListSurvey(ctx, args)),
    );
  }

  if (allowed.has("detail_survey")) {
    server.registerTool(
      "detail_survey",
      {
        title: "Detail Survey",
        description: "Detail satu survey beserta tiap bidang (ukuran lapangan, spare, m²/sisi, sisi, total, kondisi, > 3 m, catatan, jumlah foto).",
        inputSchema: {
          id: z.string().trim().describe("UUID survey"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "detail_survey", args, () => handleDetailSurvey(ctx, args)),
    );
  }

  if (allowed.has("hitung_bidang")) {
    server.registerTool(
      "hitung_bidang",
      {
        title: "Hitung Bidang",
        description: "Hitung spare (+6..10 cm kelipatan 5) dan luas m² untuk daftar bidang menggunakan rumus resmi Sekata (tanpa harga).",
        inputSchema: {
          bidang: z
            .array(
              z.object({
                lebar_cm: z.number().positive().max(999_999.99).describe("Lebar lapangan (cm)"),
                tinggi_cm: z.number().positive().max(999_999.99).describe("Tinggi lapangan (cm)"),
                sisi: z.number().int().min(1).max(99).optional().describe("Jumlah sisi (default 1)"),
              }),
            )
            .min(1)
            .max(100)
            .describe("Daftar ukuran bidang"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) =>
        runAuditedTool(ctx, "hitung_bidang", args, async () => handleHitungBidang(args)),
    );
  }

  if (allowed.has("cari_material")) {
    server.registerTool(
      "cari_material",
      {
        title: "Cari Material",
        description: "Cari material katalog aktif: kode, nama, jenis, finish, lebar, cocok untuk, catatan, dan kolom yang perlu dicek.",
        inputSchema: {
          q: z.string().trim().max(200).optional().describe("Kata kunci kode, nama, finish, atau kegunaan"),
          jenis: z.enum(JENIS_MATERIAL).optional().describe("Filter jenis material"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "cari_material", args, () => handleCariMaterial(ctx, args)),
    );
  }

  if (allowed.has("riwayat_material")) {
    server.registerTool(
      "riwayat_material",
      {
        title: "Riwayat Material",
        description: "Lihat riwayat test print, mock up, cetak besar, atau indent untuk satu material berdasarkan slug.",
        inputSchema: {
          slug: z.string().trim().min(1).max(100).describe("Slug material (mis. m03, vinyl-fabricbacked)"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "riwayat_material", args, () => handleRiwayatMaterial(ctx, args)),
    );
  }

  if (allowed.has("harga_modal")) {
    server.registerTool(
      "harga_modal",
      {
        title: "Harga Modal Material",
        description: "Lihat catatan harga modal/supplier untuk satu material berdasarkan slug (khusus admin & boss).",
        inputSchema: {
          slug: z.string().trim().min(1).max(100).describe("Slug material"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "harga_modal", args, () => handleHargaModal(ctx, args)),
    );
  }

  if (allowed.has("harga_jual")) {
    server.registerTool(
      "harga_jual",
      {
        title: "Harga Jual & Instalasi",
        description: "Lihat daftar harga jual material & instalasi aktif (DPP, diskon, minimum charge).",
        annotations: READ_ONLY_ANNOTATIONS,
      },
      () => runAuditedTool(ctx, "harga_jual", {}, () => handleHargaJual(ctx)),
    );
  }

  if (allowed.has("cari_penawaran")) {
    server.registerTool(
      "cari_penawaran",
      {
        title: "Cari Penawaran Pipeline",
        description: "Cari baris pipeline sales (nilai DPP; akun FAP otomatis hanya melihat baris Diproses via RLS).",
        inputSchema: {
          q: z.string().trim().max(200).optional().describe("Kata kunci klien, nama project, atau nomor QUO"),
          status: z
            .enum(["Aktif", "Diproses", "Batal/Lost", "Direvisi"])
            .optional()
            .describe("Filter status efektif pipeline"),
          sales: z
            .enum(["Raka", "Dimas", "Joint (ES)"])
            .optional()
            .describe("Filter sales bucket: Raka, Dimas, atau Joint (ES)"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "cari_penawaran", args, () => handleCariPenawaran(ctx, args)),
    );
  }

  if (allowed.has("ringkasan_pipeline")) {
    server.registerTool(
      "ringkasan_pipeline",
      {
        title: "Ringkasan Pipeline",
        description: "Ringkasan laporan pipeline per tahun (Laporan 1b + per sales Raka, Dimas, dan Joint (ES) terpisah, nilai DPP).",
        inputSchema: {
          tahun: z.number().int().min(2000).max(2100).optional().describe("Tahun laporan (default tahun berjalan WIB)"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "ringkasan_pipeline", args, () => handleRingkasanPipeline(ctx, args)),
    );
  }

  if (allowed.has("perlu_followup")) {
    server.registerTool(
      "perlu_followup",
      {
        title: "Perlu Follow-up",
        description: "Daftar penawaran berstatus Aktif dengan hari diam 16–45 hari (urut hari diam terlama).",
        inputSchema: {
          sales: z
            .enum(["Raka", "Dimas", "Joint (ES)"])
            .optional()
            .describe("Filter sales bucket: Raka, Dimas, atau Joint (ES)"),
        },
        annotations: READ_ONLY_ANNOTATIONS,
      },
      (args) => runAuditedTool(ctx, "perlu_followup", args, () => handlePerluFollowup(ctx, args)),
    );
  }

  if (allowed.has("siapa_saya")) {
    server.registerTool(
      "siapa_saya",
      {
        title: "Siapa Saya",
        description: "Tampilkan profil user yang terhubung, peran, tim, dan daftar tool MCP yang tersedia.",
        annotations: READ_ONLY_ANNOTATIONS,
      },
      () => runAuditedTool(ctx, "siapa_saya", {}, async () => handleSiapaSaya(ctx)),
    );
  }
}
