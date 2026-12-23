"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getHubUser, requireAdmin, requireProjectEditor } from "@/lib/auth";
import { BILLING_LABEL, canBatchUpdate, isReadOnly, isSuperuser } from "@/lib/roles";
import { TAGGED_CATEGORIES } from "@/lib/photo-category";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getStage, isItemType, progressFor, stagesForUser, stageStates, SUPPLY_LABEL, type Supply } from "@/lib/stages";
import { notifyUpdates, type NewUpdate } from "@/lib/push-notify";
import type { Profile, ProjectStatus } from "@/lib/types";
import type { FormState } from "./auth";

const STATUSES: ProjectStatus[] = ["pending", "ongoing", "done"];

function text(formData: FormData, key: string) {
  const v = String(formData.get(key) ?? "").trim();
  return v === "" ? null : v;
}

function num(formData: FormData, key: string) {
  const v = text(formData, key);
  if (v === null) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function projectFields(formData: FormData) {
  const status = String(formData.get("status") ?? "ongoing") as ProjectStatus;
  const itemTypes = formData.getAll("item_types").map(String).filter(isItemType);
  return {
    name: text(formData, "name") ?? "",
    client_name: text(formData, "client_name"),
    address: text(formData, "address"),
    notes: text(formData, "notes"),
    public_title: text(formData, "public_title"),
    city: text(formData, "city"),
    lat: num(formData, "lat"),
    lng: num(formData, "lng"),
    status: STATUSES.includes(status) ? status : "ongoing",
    item_types: itemTypes,
    custom_items: formData
      .getAll("custom_item_name")
      .map((name, i) => ({
        name: String(name).trim(),
        supply: String(formData.getAll("custom_item_supply")[i] ?? "ready") as Supply,
      }))
      .filter((it) => it.name && it.supply in SUPPLY_LABEL),
    premium_material: formData.get("premium_material") === "on",
    quo_no: text(formData, "quo_no"),
    ro_no: text(formData, "ro_no"),
    install_date: text(formData, "install_date"),
    install_confirmed: formData.get("install_confirmed") === "on",
    design_tags: formData.getAll("design_tags").map(String).filter(Boolean),
    spv_ids: formData.getAll("spv_ids").map(String).filter(Boolean),
  };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Update tahap project ini, urut dari yang terlama (untuk keadaan tiap tahap). */
async function stageUpdates(supabase: Supabase, projectId: string) {
  const { data } = await supabase
    .from("status_updates")
    .select("stage, partial")
    .eq("project_id", projectId)
    .not("stage", "is", null)
    .order("created_at");
  return (data ?? []) as { stage: string; partial: boolean }[];
}

export async function createProject(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProjectEditor();
  const fields = projectFields(formData);
  if (!fields.name) return { error: "Nama project wajib diisi." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .insert(fields)
    .select("id")
    .single();
  if (error) return { error: error.message };

  redirect(`/projects/${data.id}`);
}

export async function updateProject(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProjectEditor();
  const fields = projectFields(formData);
  if (!fields.name) return { error: "Nama project wajib diisi." };

  const supabase = await createClient();
  // Alur bisa berubah kalau jenis item diganti, jadi progress dihitung ulang dari tahap yang tercapai.
  const updates = await stageUpdates(supabase, id);
  const progress =
    updates.length && fields.status !== "done" ? { progress: progressFor(fields, stageStates(fields, updates)) } : {};
  const { error } = await supabase.from("projects").update({ ...fields, ...progress }).eq("id", id);
  if (error) return { error: error.message };
  // Foto After/Preview desain ikut tag desain project, kecuali yang sudah dikoreksi per foto.
  // Pakai admin client: Sales boleh ubah project, tapi RLS foto hanya untuk superuser.
  await createAdminClient()
    .from("photos")
    .update({ tags: fields.design_tags, tags_reviewed: fields.design_tags.length > 0 })
    .eq("project_id", id)
    .in("category", TAGGED_CATEGORIES)
    .eq("tags_custom", false);

  refresh();
  return { ok: "Tersimpan." };
}

export async function deleteProject(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: photos } = await supabase
    .from("photos")
    .select("path, thumb_path")
    .eq("project_id", id);
  const paths = (photos ?? []).flatMap((p) => [p.path, p.thumb_path]);

  // Row dulu (foto, update, flag ikut terhapus lewat cascade), baru file. Kalau hapus file gagal,
  // sisanya cuma file yatim di storage, bukan foto rusak yang masih tampil di app.
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw new Error(`Gagal menghapus project: ${error.message}`);
  if (paths.length) await supabase.storage.from("photos").remove(paths);
  redirect("/projects");
}

export async function setProjectStatus(id: string, status: ProjectStatus) {
  const user = await requireProjectEditor();
  if (!STATUSES.includes(status)) return;
  // Admin client: insert status_updates hanya lewat server action (aturan dicek di sini).
  const admin = createAdminClient();
  // Progress ikut status: Selesai = 100; balik ke Ongoing/Pending = hitung ulang dari tahap.
  // Dulu progress tidak disentuh, jadi project yang di-set Selesai lewat dropdown tertahan di angka lama.
  let progress = 100;
  if (status !== "done") {
    const [{ data: project }, { data: updates }] = await Promise.all([
      admin.from("projects").select("item_types, custom_items, premium_material").eq("id", id).single(),
      admin
        .from("status_updates")
        .select("stage, partial")
        .eq("project_id", id)
        .not("stage", "is", null)
        .order("created_at"),
    ]);
    if (!project) return;
    const states = stageStates(project, (updates ?? []) as { stage: string; partial: boolean }[]);
    // Tahap "selesai" pernah tercatat tapi status dipindah keluar dari Selesai: jangan tampilkan 100%.
    if (states.get("selesai") === "done") states.delete("selesai");
    progress = progressFor(project, states);
  }
  await admin.from("status_updates").insert({ project_id: id, status, progress, note: "", created_by: user.id });
  refresh();
}

export type UpdateInput = {
  projectId: string;
  note: string;
  stage: string | null;
  /** ETA, atau rencana pasang untuk tahap koordinasi. */
  date: string | null;
  confirmed?: boolean;
  /** Tahap baru sebagian (hanya untuk tahap yang bisa sebagian). */
  partial?: boolean;
};

/**
 * Simpan satu update. Status & progress mengikuti tahap, tidak diisi manual.
 * Dipakai form update dan upload foto (satu batch upload = satu update).
 */
export async function postUpdate(input: UpdateInput): Promise<FormState> {
  const user = await getHubUser();
  const out: { update?: NewUpdate } = {};
  const res = await insertUpdate(user, input, out);
  const update = out.update;
  // Push dikirim setelah respons: aksi tidak menunggu, dan notifikasi gagal tidak menggagalkan update.
  if (update) after(() => notifyUpdates([update], user.id));
  return res;
}

/** Isi postUpdate tanpa notifikasi; `out.update` terisi kalau tersimpan (batch mengirim satu notifikasi ringkas). */
async function insertUpdate(user: Profile, input: UpdateInput, out: { update?: NewUpdate }): Promise<FormState> {
  if (isReadOnly(user)) return { error: "Akun Owner hanya bisa melihat." };
  const note = input.note.trim();
  if (!input.projectId) return { error: "Pilih project." };
  if (!note && !input.stage) return { error: "Pilih tahap atau isi catatan." };

  const supabase = await createClient();
  let fields: {
    stage?: string;
    eta?: string | null;
    confirmed?: boolean | null;
    partial?: boolean;
    status?: ProjectStatus;
    progress?: number;
  } = {};
  let plan: { install_date: string; install_confirmed: boolean } | null = null;
  if (input.stage) {
    const { data: project } = await supabase
      .from("projects")
      .select("item_types, custom_items, premium_material")
      .eq("id", input.projectId)
      .single();
    if (!project) return { error: "Project tidak ditemukan." };
    const stage = getStage(input.stage);
    if (!stage || !stagesForUser(project, user).includes(stage))
      return { error: "Tahap ini tidak bisa dipilih untuk project/akun ini." };
    if (stage.done) {
      const { count } = await supabase
        .from("photos")
        .select("id", { count: "exact", head: true })
        .eq("project_id", input.projectId)
        .eq("category", "after");
      if (!count) return { error: "Upload minimal 1 foto After dulu sebelum tandai Selesai." };
    }
    const partial = Boolean(stage.partial && input.partial);
    const updates = await stageUpdates(supabase, input.projectId);
    const date = stage.eta || stage.plan ? input.date || null : null;
    fields = {
      stage: stage.key,
      eta: date,
      confirmed: stage.plan && date ? Boolean(input.confirmed) : null,
      partial,
      status: stage.done ? "done" : "ongoing",
      progress: progressFor(project, stageStates(project, [...updates, { stage: stage.key, partial }])),
    };
    if (stage.plan && date) plan = { install_date: date, install_confirmed: Boolean(input.confirmed) };
  }

  // Admin client: RLS tidak lagi mengizinkan insert langsung dari browser, karena trigger
  // apply_status_update menyalin status/progress/tagihan ke project tanpa cek tim & foto After di atas.
  const { error } = await createAdminClient().from("status_updates").insert({
    project_id: input.projectId,
    note,
    ...fields,
    created_by: user.id,
  });
  if (error) return { error: error.message };
  // Jadwal bisa berubah-ubah: rencana terakhir yang diisi jadi tanggal pasang project.
  if (plan) await supabase.from("projects").update(plan).eq("id", input.projectId);

  refresh();
  out.update = { projectId: input.projectId, stage: fields.stage ?? null, partial: fields.partial, note };
  return { ok: "Update terkirim." };
}

/**
 * Hitung ulang project dari riwayat update setelah ada update yang diedit: progress, tahap
 * sekarang (+ sebagian, ETA), dan rencana pasang dari update koordinasi terakhir.
 * `doneChanged`: tahap Selesai ikut berubah, jadi status Selesai/Ongoing dihitung ulang juga.
 * `planChanged`: update koordinasi ikut diedit; kalau tidak ada lagi rencana bertanggal, tanggal pasang
 * project dikosongkan (tanggal yang diisi manual di form project tidak disentuh kalau bukan karena ini).
 */
async function recomputeProject(
  supabase: Supabase,
  projectId: string,
  doneChanged: boolean,
  planChanged: boolean,
) {
  const { data: project } = await supabase
    .from("projects")
    .select("status, item_types, custom_items, premium_material")
    .eq("id", projectId)
    .single();
  const { data } = await supabase
    .from("status_updates")
    .select("stage, partial, eta, confirmed")
    .eq("project_id", projectId)
    .not("stage", "is", null)
    .order("created_at");
  if (!project) return;
  const updates = (data ?? []) as { stage: string; partial: boolean; eta: string | null; confirmed: boolean | null }[];
  const states = stageStates(project, updates);
  const last = updates.at(-1);
  const plan = updates.filter((u) => getStage(u.stage)?.plan && u.eta).at(-1);
  const status = doneChanged ? (states.has("selesai") ? "done" : "ongoing") : project.status;
  await supabase
    .from("projects")
    .update({
      stage: last?.stage ?? null,
      stage_partial: last?.partial ?? false,
      eta: last?.eta ?? null,
      status,
      ...(status === "done" ? (doneChanged ? { progress: 100 } : {}) : { progress: progressFor(project, states) }),
      ...(plan
        ? { install_date: plan.eta, install_confirmed: Boolean(plan.confirmed) }
        : planChanged
          ? { install_date: null, install_confirmed: false }
          : {}),
    })
    .eq("id", projectId);
}

/**
 * Edit satu update: tahap (judul), Beres/Sebagian, tanggal ETA/rencana pasang, dan catatan.
 * Hanya pengirimnya atau superuser; tahap mengikuti aturan yang sama dengan Kirim update.
 */
export async function editUpdate(input: {
  id: string;
  note: string;
  stage: string | null;
  partial: boolean;
  date: string | null;
  confirmed: boolean;
}): Promise<FormState> {
  const user = await getHubUser();
  // Admin client: RLS update status_updates hanya untuk superuser, izin pengirim dicek di sini.
  const supabase = createAdminClient();
  const { data: u } = await supabase
    .from("status_updates")
    .select("project_id, stage, status, billing, created_by")
    .eq("id", input.id)
    .single();
  if (!u) return { error: "Update tidak ditemukan." };
  if (u.created_by !== user.id && !isSuperuser(user))
    return { error: "Hanya pengirim update atau superuser yang bisa mengedit." };

  // Update tagihan: judulnya status tagihan, tahapnya tidak diubah di sini.
  const stageKey = u.billing ? u.stage : input.stage || null;
  const stage = getStage(stageKey);
  if (stageKey && stageKey !== u.stage) {
    const { data: project } = await supabase
      .from("projects")
      .select("item_types, custom_items, premium_material")
      .eq("id", u.project_id)
      .single();
    if (!project || !stage || !stagesForUser(project, user).includes(stage))
      return { error: "Tahap ini tidak bisa dipilih untuk project/akun ini." };
    if (stage.done) {
      const { count } = await supabase
        .from("photos")
        .select("id", { count: "exact", head: true })
        .eq("project_id", u.project_id)
        .eq("category", "after");
      if (!count) return { error: "Upload minimal 1 foto After dulu sebelum tandai Selesai." };
    }
  }

  const date = stage?.eta || stage?.plan ? input.date || null : null;
  const fields = {
    note: input.note.trim(),
    stage: stageKey,
    partial: Boolean(stage?.partial && input.partial),
    eta: date,
    confirmed: stage?.plan && date ? input.confirmed : null,
    // Status update mengikuti tahap; update tanpa tahap (catatan saja) tidak mengubah status.
    status: stage ? (stage.done ? "done" : "ongoing") : u.stage ? null : u.status,
    edited_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("status_updates").update(fields).eq("id", input.id);
  if (error) return { error: error.message };
  await recomputeProject(
    supabase,
    u.project_id,
    u.stage === "selesai" || stageKey === "selesai",
    Boolean(getStage(u.stage)?.plan || stage?.plan),
  );

  refresh();
  return { ok: "Tersimpan." };
}

export async function postStatusUpdate(_prev: FormState, formData: FormData): Promise<FormState> {
  return postUpdate({
    projectId: String(formData.get("project_id") ?? ""),
    note: String(formData.get("note") ?? ""),
    stage: text(formData, "stage"),
    date: text(formData, "eta"),
    confirmed: formData.get("confirmed") === "on",
    partial: formData.get("partial") === "1",
  });
}

/**
 * Update banyak project sekaligus (FAP/Sales): barang ready di kantor, atau status tagihan.
 * Tetap tercatat satu update per project supaya riwayat tiap project lengkap.
 */
export async function postBatchUpdate(input: {
  projectIds: string[];
  kind: "ready" | "billing";
  billing?: string;
  /** Barang baru datang sebagian. */
  partial?: boolean;
  note: string;
}): Promise<FormState> {
  const user = await getHubUser();
  if (!canBatchUpdate(user)) return { error: "Akun ini tidak punya akses update barang/tagihan." };
  if (input.projectIds.length === 0) return { error: "Pilih minimal satu project." };

  if (input.kind === "ready") {
    const done: NewUpdate[] = [];
    for (const projectId of input.projectIds) {
      const out: { update?: NewUpdate } = {};
      const r = await insertUpdate(
        user,
        { projectId, stage: "ready", note: input.note, date: null, partial: input.partial },
        out,
      );
      if (out.update) done.push(out.update);
      if (r?.error) {
        if (done.length) after(() => notifyUpdates(done, user.id));
        return { error: r.error };
      }
    }
    after(() => notifyUpdates(done, user.id));
    return {
      ok: `${input.projectIds.length} project: barang ready di kantor${input.partial ? " (sebagian)" : ""}.`,
    };
  }

  if (!input.billing || !BILLING_LABEL[input.billing]) return { error: "Pilih status tagihan." };
  const { error } = await createAdminClient().from("status_updates").insert(
    input.projectIds.map((projectId) => ({
      project_id: projectId,
      billing: input.billing,
      note: input.note.trim(),
      created_by: user.id,
    })),
  );
  if (error) return { error: error.message };
  refresh();
  const billing = input.billing;
  const note = input.note.trim();
  after(() => notifyUpdates(input.projectIds.map((projectId) => ({ projectId, billing, note })), user.id));
  return { ok: `${input.projectIds.length} project: tagihan → ${BILLING_LABEL[input.billing]}.` };
}
