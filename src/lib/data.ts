import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import type { PickerOption } from "@/components/project-picker";
import { isValidKatalogToken, katalogThumbPath } from "./katalog";
import type { PhotoCategory } from "./photo-category";
import { normalize } from "./search";
import { itemNames, stageLabel } from "./stages";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";
import type { BidangDb, SurveyStatus } from "./survey";
import {
  PHOTO_COLUMNS,
  type AgentTokenItem,
  type DesignTag,
  type Flag,
  type KatalogLinkItem,
  type Laporan1bRow,
  type Material,
  type MaterialHistoryItem,
  type MaterialPrice,
  type MaterialView,
  type PhotoRow,
  type PhotoView,
  type PipelineBatchInfo,
  type PipelineCalcRow,
  type PipelineClientDetail,
  type PipelineDetail,
  type PipelineFollowupItem,
  type PipelineLinkedProject,
  type PipelineRawOverrides,
  type PipelineRefRow,
  type Project,
  type PublicMaterial,
  type PublicRiwayat,
  type SellPriceItem,
  type StatusUpdate,
  type SurveyDetail,
  type SurveyListItem,
  type SurveyPhoto,
  type SurveyPhotoView,
} from "./types";

const BUCKET = "photos";
// 1 jam: cukup untuk satu sesi buka galeri/lightbox, dan link yang terlanjur diteruskan cepat mati.
// Sama dengan cache-control default file yang di-upload (3600 detik).
const URL_TTL = 60 * 60;

/** Kolom yang diambil dari tabel photos (lihat PHOTO_COLUMNS). */
const PHOTO_SELECT = PHOTO_COLUMNS.join(", ");

/** Signed URL per path yang sudah dibuat di request ini (React cache: satu Map per request). */
const signedUrls = cache(() => new Map<string, Promise<string>>());

async function signBatch(paths: string[]): Promise<Map<string | null, string | null>> {
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, URL_TTL);
  return new Map((data ?? []).map((d) => [d.path, d.signedUrl] as const));
}

async function getSignedUrlMap(paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const known = signedUrls();
  const missing = unique.filter((path) => !known.has(path));
  if (missing.length) {
    const batch = signBatch(missing);
    for (const path of missing) known.set(path, batch.then((byPath) => byPath.get(path) ?? ""));
  }
  const entries = await Promise.all(unique.map(async (path) => [path, await known.get(path)!] as const));
  return new Map(entries);
}

/**
 * Tambahkan signed URL (thumb + full) ke daftar foto: satu panggilan createSignedUrls per batch.
 * Path yang sudah di-sign di request yang sama dipakai ulang, tidak dibuat lagi.
 */
export async function withUrls(photos: PhotoRow[]): Promise<PhotoView[]> {
  if (photos.length === 0) return [];
  const urls = await getSignedUrlMap(photos.flatMap((p) => [p.thumb_path, p.path]));
  return photos.map((p) => ({
    ...p,
    thumbUrl: urls.get(p.thumb_path) ?? "",
    url: urls.get(p.path) ?? "",
  }));
}

export async function getDesignTags(): Promise<DesignTag[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("design_tags")
    .select("slug, label, sort")
    .order("sort");
  return data ?? [];
}

export async function getProjects(client?: SupabaseClient): Promise<Project[]> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase
    .from("projects")
    .select("*")
    .order("updated_at", { ascending: false });
  return (data ?? []) as Project[];
}

export async function getProject(id: string, client?: SupabaseClient): Promise<Project | null> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return data as Project | null;
}

export type PhotoFilter = {
  projectId?: string;
  tag?: string;
  categories?: PhotoCategory[];
  unreviewed?: boolean;
};

/** Jumlah foto per "Muat lagi" di galeri (habis dibagi 2/3/4 kolom grid). */
export const GALLERY_PAGE = 48;

function photosQuery(
  supabase: SupabaseClient,
  filter: PhotoFilter,
  options?: { count: "exact"; head: true },
) {
  let q = supabase.from("photos").select(PHOTO_SELECT, options);
  if (filter.projectId) q = q.eq("project_id", filter.projectId);
  if (filter.tag) q = q.contains("tags", [filter.tag]);
  if (filter.categories) q = q.in("category", filter.categories);
  // Antrean review: foto After/desain yang belum ber-tag, atau foto yang belum punya kategori.
  if (filter.unreviewed) q = q.or("tags_reviewed.eq.false,category.is.null");
  return q;
}

/** Baris foto terbaru dulu; id sebagai pemecah seri supaya halaman (offset) stabil. */
async function photoRows(filter: PhotoFilter, offset: number, limit: number): Promise<PhotoRow[]> {
  const supabase = await createClient();
  const { data } = await photosQuery(supabase, filter)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);
  return (data ?? []) as unknown as PhotoRow[];
}

export async function getPhotos(
  filter: PhotoFilter & { limit?: number; offset?: number },
): Promise<PhotoView[]> {
  return withUrls(await photoRows(filter, filter.offset ?? 0, filter.limit ?? 200));
}

/** Satu halaman foto + apakah masih ada sesudahnya (ambil 1 baris lebih, tanpa query count). */
export async function getPhotoPage(
  filter: PhotoFilter,
  offset: number,
  limit: number,
): Promise<{ photos: PhotoView[]; more: boolean }> {
  const rows = await photoRows(filter, offset, limit + 1);
  return { photos: await withUrls(rows.slice(0, limit)), more: rows.length > limit };
}

/** Jumlah foto sesuai filter, tanpa mengambil barisnya. */
export async function countPhotos(filter: PhotoFilter, client?: SupabaseClient): Promise<number> {
  const supabase = client ?? (await createClient());
  const { count } = await photosQuery(supabase, filter, { count: "exact", head: true });
  return count ?? 0;
}

export async function getStatusUpdates(
  projectId?: string,
  limit = 50,
  client?: SupabaseClient,
): Promise<StatusUpdate[]> {
  const supabase = client ?? (await createClient());
  let q = supabase
    .from("status_updates")
    .select(
      "id, project_id, status, progress, stage, eta, confirmed, partial, billing, note, edited_at, created_by, created_at, author:profiles!status_updates_created_by_fkey(full_name)",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (projectId) q = q.eq("project_id", projectId);
  const { data } = await q;
  return (data ?? []) as unknown as StatusUpdate[];
}

/** Baris RPC project_covers: satu per project yang punya foto, thumbs terbaru dulu. */
type CoverRow = { project_id: string; photo_count: number; thumbs: PhotoRow[] };

/** Jumlah foto & 4 foto terbaru per project, sampul = yang pertama (untuk peta, daftar project, papan status). */
export async function getProjectCovers(): Promise<
  Map<string, { count: number; cover: PhotoView | null; thumbs: PhotoView[] }>
> {
  const supabase = await createClient();
  // Hitung & pilih sampul di Postgres; select semua baris foto terpotong max-rows PostgREST (1000).
  const { data } = await supabase.rpc("project_covers", { max_thumbs: 4 });
  const rows = (data ?? []) as CoverRow[];

  // Satu batch sign untuk semua sampul, lalu dibagi lagi per project sesuai urutan.
  const withUrl = await withUrls(rows.flatMap((r) => r.thumbs));
  const result = new Map<
    string,
    { count: number; cover: PhotoView | null; thumbs: PhotoView[] }
  >();
  let offset = 0;
  for (const r of rows) {
    const thumbs = withUrl.slice(offset, offset + r.thumbs.length);
    offset += r.thumbs.length;
    result.set(r.project_id, {
      count: r.photo_count,
      cover: thumbs[0] ?? null,
      thumbs,
    });
  }
  return result;
}

/**
 * Teks pencarian per project: nama, lokasi, client, nomor QUO/RO, catatan,
 * jenis item, tahap, dan tag desain dari foto-fotonya.
 */
export async function getProjectSearch(projects: Project[]): Promise<Map<string, string>> {
  const supabase = await createClient();
  const [{ data: photoTags }, tags] = await Promise.all([
    // Tag distinct per project dari RPC, bukan semua baris foto (terpotong max-rows).
    supabase.rpc("project_photo_tags"),
    getDesignTags(),
  ]);
  const tagLabel = new Map(tags.map((t) => [t.slug, t.label]));
  const tagsByProject = new Map(
    ((photoTags ?? []) as { project_id: string; tags: string[] }[]).map((p) => [
      p.project_id,
      p.tags.map((t) => `${t} ${tagLabel.get(t) ?? ""}`),
    ]),
  );
  return new Map(
    projects.map((p) => [
      p.id,
      normalize(
        [
          p.name,
          p.city,
          p.address,
          p.client_name,
          p.public_title,
          p.quo_no,
          p.ro_no,
          p.notes,
          ...itemNames(p),
          p.premium_material && "material premium",
          p.stage && stageLabel(p.stage, undefined, p.stage_partial),
          ...p.design_tags.map((t) => `${t} ${tagLabel.get(t) ?? ""}`),
          ...(tagsByProject.get(p.id) ?? []),
        ]
          .filter(Boolean)
          .join(" "),
      ),
    ]),
  );
}

/** Akun tim SPV lapangan (untuk penanggung jawab project). */
export async function getSpvs(client?: SupabaseClient): Promise<{ id: string; full_name: string }[]> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name")
    .contains("teams", ["spv"])
    .order("full_name");
  return data ?? [];
}

/** Flag yang belum diperbaiki; tanpa filter = semua (untuk superuser). */
export async function getOpenFlags(
  filter: { assignee?: string; projectId?: string } = {},
  client?: SupabaseClient,
): Promise<Flag[]> {
  const supabase = client ?? (await createClient());
  let q = supabase
    .from("flags")
    .select("id, project_id, target_type, target_id, reason, assignee, created_at, project:projects(name)")
    .is("resolved_at", null)
    .order("created_at", { ascending: false });
  if (filter.assignee) q = q.eq("assignee", filter.assignee);
  if (filter.projectId) q = q.eq("project_id", filter.projectId);
  const { data } = await q;
  return (data ?? []) as unknown as Flag[];
}

/** Pilihan ProjectPicker (upload & pindah foto): project yang masih jalan di atas. */
export async function getProjectOptions(projects: Project[]): Promise<PickerOption[]> {
  const search = await getProjectSearch(projects);
  return [...projects]
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done"))
    .map((p) => ({
      id: p.id,
      label: `${p.name}${p.city ? ` (${p.city})` : ""}${p.status === "done" ? " · selesai" : ""}`,
      search: search.get(p.id) ?? "",
    }));
}

/** Flag foto terbuka dalam bentuk yang dipakai PhotoGrid: id foto → alasan & pengisi. */
export function photoFlags(flags: Flag[]) {
  return Object.fromEntries(
    flags.filter((f) => f.target_type === "photo").map((f) => [f.target_id, { reason: f.reason, assignee: f.assignee }]),
  );
}

const SURVEY_SELECT =
  "id, project_id, status, quo_no, tanggal, spv_id, spv_nama, proyek, consultant, lokasi, akses_lantai, akses_lift, akses_jam_kerja, catatan_umum, jumlah_bidang, total_m2, is_contoh, read_at, read_by, created_by, created_at, updated_at, spv:profiles!surveys_spv_id_fkey(full_name), project:projects(id, name)";

/** Daftar survey lapangan (opsional filter status), terbaru dulu. */
export async function getSurveys(
  status?: SurveyStatus | null,
  client?: SupabaseClient,
): Promise<SurveyListItem[]> {
  const supabase = client ?? (await createClient());
  let q = supabase
    .from("surveys")
    .select(SURVEY_SELECT)
    .order("tanggal", { ascending: false })
    .order("created_at", { ascending: false });
  if (status) q = q.eq("status", status);
  const { data } = await q;
  return ((data ?? []) as unknown as SurveyListItem[]).map((s) => ({
    ...s,
    total_m2: Number(s.total_m2 ?? 0),
  }));
}

/** Detail satu survey beserta daftar bidang (urut) dan foto per bidang (signed URL). */
export async function getSurvey(id: string): Promise<SurveyDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data: surveyRow } = await supabase
    .from("surveys")
    .select(`${SURVEY_SELECT}, reader:profiles!surveys_read_by_fkey(full_name)`)
    .eq("id", id)
    .maybeSingle();
  if (!surveyRow) return null;

  const { data: bidangData } = await supabase
    .from("survey_bidang")
    .select(
      "id, urut, nama, lebar_cm, tinggi_cm, sisi, kondisi, kondisi_lain, tinggi_lebih_3m, catatan, spare_lebar_cm, spare_tinggi_cm, spare_kurang, m2_per_sisi, m2_total",
    )
    .eq("survey_id", id)
    .order("urut");

  const bidangRows = ((bidangData ?? []) as unknown as BidangDb[]).map((b) => ({
    ...b,
    lebar_cm: Number(b.lebar_cm),
    tinggi_cm: Number(b.tinggi_cm),
    m2_per_sisi: Number(b.m2_per_sisi),
    m2_total: Number(b.m2_total),
  }));

  const photosByBidang = new Map<string, SurveyPhotoView[]>();
  if (bidangRows.length > 0) {
    const { data: photoData } = await supabase
      .from("survey_photos")
      .select("id, bidang_id, path, thumb_path, width, height, uploaded_by, created_at")
      .in(
        "bidang_id",
        bidangRows.map((b) => b.id),
      )
      .order("created_at");
    const photos = (photoData ?? []) as unknown as SurveyPhoto[];
    const urls = await getSignedUrlMap(photos.flatMap((p) => [p.thumb_path ?? p.path, p.path]));
    for (const p of photos) {
      const list = photosByBidang.get(p.bidang_id) ?? [];
      list.push({
        ...p,
        url: urls.get(p.path) ?? "",
        thumbUrl: urls.get(p.thumb_path ?? p.path) ?? urls.get(p.path) ?? "",
      });
      photosByBidang.set(p.bidang_id, list);
    }
  }

  const survey = surveyRow as unknown as SurveyDetail["survey"];
  return {
    survey: { ...survey, total_m2: Number(survey.total_m2 ?? 0) },
    bidang: bidangRows.map((b) => ({
      ...b,
      photos: photosByBidang.get(b.id) ?? [],
    })),
  };
}

// ---------------------------------------------------------------------------
// Modul Katalog material & test print
// ---------------------------------------------------------------------------

const MATERIAL_COLUMNS =
  "id, slug, kode, nama, jenis, finish, lebar, cocok, catatan, catatan_internal, item_accurate, cek, urut, foto_path, legacy_foto_id, aktif, created_at, updated_at";

async function withMaterialUrls(rows: Material[]): Promise<MaterialView[]> {
  const paths = rows.flatMap((m) => {
    const thumb = katalogThumbPath(m.foto_path);
    return [m.foto_path, thumb].filter((p): p is string => Boolean(p));
  });
  const urls = await getSignedUrlMap(paths);
  return rows.map((m) => {
    const fotoUrl = m.foto_path ? urls.get(m.foto_path) || null : null;
    const thumbPath = katalogThumbPath(m.foto_path);
    const thumbUrl = thumbPath ? urls.get(thumbPath) || fotoUrl : null;
    return { ...m, fotoUrl, thumbUrl };
  });
}

/** Daftar material katalog (urut `urut, kode`). Non-admin hanya melihat yang `aktif`. */
export async function getMaterials(options?: { includeInactive?: boolean }): Promise<MaterialView[]> {
  const supabase = await createClient();
  let q = supabase.from("materials").select(MATERIAL_COLUMNS).order("urut").order("kode");
  if (!options?.includeInactive) {
    q = q.eq("aktif", true);
  }
  const { data } = await q;
  return withMaterialUrls((data ?? []) as unknown as Material[]);
}

/** Opsi material ringkas untuk dropdown preset harga jual. */
export async function getMaterialOptions(): Promise<
  { id: string; slug: string; kode: string; nama: string; aktif: boolean }[]
> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("materials")
    .select("id, slug, kode, nama, aktif")
    .order("urut")
    .order("kode");
  return (data ?? []) as { id: string; slug: string; kode: string; nama: string; aktif: boolean }[];
}

/**
 * Detail satu material beserta riwayatnya.
 * `material_prices` hanya di-query bila `includePrices` true (admin / boss).
 */
export async function getMaterialDetail(
  slug: string,
  options?: { includePrices?: boolean },
): Promise<{
  material: MaterialView;
  history: MaterialHistoryItem[];
  prices: MaterialPrice[];
} | null> {
  if (!slug) return null;
  const supabase = await createClient();
  const { data: matRow } = await supabase
    .from("materials")
    .select(MATERIAL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (!matRow) return null;

  const [material] = await withMaterialUrls([matRow as unknown as Material]);

  const historyPromise = supabase
    .from("material_history")
    .select(
      "id, legacy_id, material_id, tipe, tanggal, tanggal_presisi, ro_no, project_id, proyek, varian, ukuran, hasil, catatan, perlu_cek, created_by, created_at, updated_at, project:projects(id, name), author:profiles!material_history_created_by_fkey(full_name)",
    )
    .eq("material_id", material.id)
    .order("tanggal", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  const pricesPromise = options?.includePrices
    ? supabase
        .from("material_prices")
        .select("id, material_id, urut, label, nilai_teks, nilai, satuan, sumber, updated_by, updated_at")
        .eq("material_id", material.id)
        .order("urut")
        .order("id")
    : null;

  const [{ data: historyRows }, pricesRes] = await Promise.all([historyPromise, pricesPromise]);

  const prices = ((pricesRes?.data ?? []) as unknown as MaterialPrice[]).map((p) => ({
    ...p,
    nilai: p.nilai === null || p.nilai === undefined ? null : Number(p.nilai),
  }));

  return {
    material,
    history: (historyRows ?? []) as unknown as MaterialHistoryItem[],
    prices,
  };
}

/** Daftar harga jual (`sell_prices`). Hanya untuk user yang lolos `canSeeHargaJual`. */
export async function getSellPrices(client?: SupabaseClient): Promise<SellPriceItem[]> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase
    .from("sell_prices")
    .select(
      "id, kind, material_id, label, harga, satuan, diskon_persen, min_charge, catatan, aktif, urut, updated_by, updated_at, material:materials(id, slug, kode, nama)",
    )
    .order("kind")
    .order("urut")
    .order("label");
  return ((data ?? []) as unknown as SellPriceItem[]).map((r) => ({
    ...r,
    harga: Number(r.harga),
    diskon_persen: Number(r.diskon_persen ?? 0),
    min_charge: r.min_charge === null || r.min_charge === undefined ? null : Number(r.min_charge),
  }));
}

/** Daftar link klien (admin saja; tidak pernah mengambil `token_sha256`). */
export async function getKatalogLinks(): Promise<KatalogLinkItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("katalog_links")
    .select("id, label, expires_at, revoked_at, created_by, created_at, last_used_at, creator:profiles!katalog_links_created_by_fkey(full_name)")
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as KatalogLinkItem[];
}

/**
 * Katalog publik untuk klien via RPC `katalog_publik(p_token)` menggunakan service role.
 * Token tidak valid / kedaluwarsa / dicabut (error 42501) → `null`.
 */
export async function getPublicKatalog(
  token: string,
): Promise<{ materials: PublicMaterial[]; riwayat: PublicRiwayat[] } | null> {
  await connection();
  if (!isValidKatalogToken(token)) return null;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("katalog_publik", { p_token: token });
  if (error) {
    if (error.code === "42501" || /forbidden/i.test(error.message)) return null;
    throw new Error(`Gagal memuat katalog publik: ${error.message}`);
  }

  const payload = (data ?? {}) as {
    materials?: Omit<PublicMaterial, "fotoUrl" | "thumbUrl">[];
    riwayat?: PublicRiwayat[];
  };
  const rawMaterials = payload.materials ?? [];
  const paths = rawMaterials.flatMap((m) => {
    const thumb = katalogThumbPath(m.foto_path);
    return [m.foto_path, thumb].filter((p): p is string => Boolean(p));
  });

  const urlMap = new Map<string, string>();
  if (paths.length > 0) {
    const uniquePaths = [...new Set(paths)];
    const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(uniquePaths, URL_TTL);
    for (const s of signed ?? []) {
      if (s.path && s.signedUrl) urlMap.set(s.path, s.signedUrl);
    }
  }

  const materials: PublicMaterial[] = rawMaterials.map((m) => {
    const fotoUrl = m.foto_path ? urlMap.get(m.foto_path) ?? null : null;
    const thumbPath = katalogThumbPath(m.foto_path);
    const thumbUrl = thumbPath ? urlMap.get(thumbPath) ?? fotoUrl : null;
    return { ...m, fotoUrl, thumbUrl };
  });

  return {
    materials,
    riwayat: payload.riwayat ?? [],
  };
}

// ---------------------------------------------------------------------------
// Modul Pipeline + Laporan (fase cermin, baca-saja)
// ---------------------------------------------------------------------------

const PIPELINE_CALC_SELECT =
  "id, tahap, tgl, pic, sales, klien, client_id, source, interest, project_name, last_fu, catatan, quo_no, quo_date, quo_value, company, legacy_id, revisi_dari, so_date, project_id, owner_id, import_batch_id, sheet_row, needs_review, hari_diam, direvisi, tahap_efektif, status, idle, perlu_fu, client_status_eff, client_type_eff, consultant_eff, project_type_eff, termin_eff, tgl_so_eff, periode_tgl, periode_quo, periode_so, cek";

const PIPELINE_REF_SELECT =
  "id, quo_no, quo_date, quo_value, klien, project_name, status, tahap_efektif, revisi_dari";

function mapPipelineRow(r: PipelineCalcRow): PipelineCalcRow {
  return {
    ...r,
    quo_value: r.quo_value === null || r.quo_value === undefined ? null : Number(r.quo_value),
    hari_diam: r.hari_diam === null || r.hari_diam === undefined ? null : Number(r.hari_diam),
    termin_eff: r.termin_eff === null || r.termin_eff === undefined ? null : Number(r.termin_eff),
    cek: Array.isArray(r.cek) ? r.cek : [],
  };
}

function mapPipelineRefRow(r: PipelineRefRow): PipelineRefRow {
  return {
    ...r,
    quo_value: r.quo_value === null || r.quo_value === undefined ? null : Number(r.quo_value),
  };
}

/**
 * Semua baris dari view `sales_pipeline_calc` sesuai RLS sesi (boss/sales/admin semua; FAP Diproses saja).
 * Menggunakan pagination per 1000 baris agar tidak terpotong batas default PostgREST.
 */
export async function getPipelineRows(client?: SupabaseClient): Promise<PipelineCalcRow[]> {
  const supabase = client ?? (await createClient());
  const pageSize = 1000;
  const rows: PipelineCalcRow[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("sales_pipeline_calc")
      .select(PIPELINE_CALC_SELECT)
      .order("tgl", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`Gagal memuat pipeline: ${error.message}`);
    const batch = ((data ?? []) as unknown as PipelineCalcRow[]).map(mapPipelineRow);
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }

  return rows;
}

/** Info batch sinkron terakhir (hanya kolom `label` dan `snapshot_at` lewat admin client karena RLS admin-only). */
export async function getLatestPipelineBatch(): Promise<PipelineBatchInfo | null> {
  if (!process.env.SUPABASE_SECRET_KEY) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("sales_import_batches")
      .select("label, snapshot_at")
      .order("snapshot_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data as PipelineBatchInfo | null) ?? null;
  } catch {
    return null;
  }
}

/** Detail satu baris pipeline beserta override asli, master klien, project tertaut, rantai revisi, dan FU. */
export async function getPipelineDetail(id: string): Promise<PipelineDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data: calcRow } = await supabase
    .from("sales_pipeline_calc")
    .select(PIPELINE_CALC_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (!calcRow) return null;

  const row = mapPipelineRow(calcRow as unknown as PipelineCalcRow);

  const [rawRes, clientRes, projectRes, followupsRes, penerusRes] = await Promise.all([
    supabase
      .from("sales_pipeline")
      .select(
        "client_status, client_type, consultant_id, project_type, termin, nama_asli, accurate_synced_at, created_at, updated_at, consultant:sales_consultants(id, name)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("sales_clients")
      .select(
        "id, name, initial_status, default_client_type, default_project_type, default_termin, peran, notes, from_master, default_consultant:sales_consultants(id, name)",
      )
      .eq("id", row.client_id)
      .maybeSingle(),
    row.project_id
      ? supabase.from("projects").select("id, name, status, quo_no, ro_no").eq("id", row.project_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("sales_followups")
      .select("id, pipeline_id, tgl, kind, note, created_at, author:profiles(full_name)")
      .eq("pipeline_id", id)
      .order("tgl", { ascending: false })
      .order("created_at", { ascending: false }),
    row.quo_no
      ? supabase
          .from("sales_pipeline_calc")
          .select(PIPELINE_REF_SELECT)
          .eq("revisi_dari", row.quo_no)
          .order("quo_date", { ascending: true })
          .order("tgl", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  // Telusuri rantai revisi ke belakang (max 10 hop, tahan cycle).
  const revisiAsal: PipelineRefRow[] = [];
  const seenQuo = new Set<string>(row.quo_no ? [row.quo_no] : []);
  let cursor = row.revisi_dari;
  for (let hop = 0; cursor && hop < 10 && !seenQuo.has(cursor); hop += 1) {
    seenQuo.add(cursor);
    const { data: parentRow } = await supabase
      .from("sales_pipeline_calc")
      .select(PIPELINE_REF_SELECT)
      .eq("quo_no", cursor)
      .maybeSingle();
    if (!parentRow) break;
    const mapped = mapPipelineRefRow(parentRow as unknown as PipelineRefRow);
    revisiAsal.push(mapped);
    cursor = mapped.revisi_dari;
  }
  revisiAsal.reverse();

  return {
    row,
    raw: (rawRes.data as unknown as PipelineRawOverrides | null) ?? null,
    client: (clientRes.data as unknown as PipelineClientDetail | null) ?? null,
    project: (projectRes.data as unknown as PipelineLinkedProject | null) ?? null,
    followups: (followupsRes.data ?? []) as unknown as PipelineFollowupItem[],
    revisiAsal,
    revisiPenerus: ((penerusRes.data ?? []) as unknown as PipelineRefRow[]).map(mapPipelineRefRow),
  };
}

/** Tabel Laporan 1b dari RPC `sales_laporan_1b` lewat client sesi. */
export async function getLaporan1b(year: number, client?: SupabaseClient): Promise<Laporan1bRow[]> {
  const supabase = client ?? (await createClient());
  const { data, error } = await supabase.rpc("sales_laporan_1b", { p_year: year });
  if (error) throw new Error(`Gagal memuat laporan 1b: ${error.message}`);
  return ((data ?? []) as unknown as Laporan1bRow[]).map((r) => ({
    periode: Number(r.periode),
    penawaran: Number(r.penawaran),
    diproses: Number(r.diproses),
    batal_lost: Number(r.batal_lost),
    terbuka: Number(r.terbuka),
    pct_berhasil: r.pct_berhasil === null || r.pct_berhasil === undefined ? null : Number(r.pct_berhasil),
    nilai_batal_lost: Number(r.nilai_batal_lost ?? 0),
    nilai_terbuka: Number(r.nilai_terbuka ?? 0),
  }));
}

/** Target bulanan dari `sales_targets` untuk tahun tertentu (null bila belum diset). */
export async function getSalesTarget(year: number, client?: SupabaseClient): Promise<number | null> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase
    .from("sales_targets")
    .select("monthly_target")
    .eq("year", year)
    .maybeSingle();
  if (!data || data.monthly_target === null || data.monthly_target === undefined) return null;
  return Number(data.monthly_target);
}

/** Daftar token MCP milik user sendiri (tidak pernah mengambil `token_sha256`). */
export async function getAgentTokens(
  profileId: string,
  client?: SupabaseClient,
): Promise<AgentTokenItem[]> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase
    .from("agent_tokens")
    .select("id, label, expires_at, revoked_at, last_used_at, created_at")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false });
  return (data ?? []) as AgentTokenItem[];
}
