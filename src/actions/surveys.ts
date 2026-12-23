"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after as afterResponse } from "next/server";
import { z } from "zod";
import { getHubUser } from "@/lib/auth";
import { canReviewSurvey, canWriteSurvey } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { notifySurveyBaru } from "@/lib/push-notify";
import {
  planBidangSync,
  surveyAccess,
  surveyPhotoPaths,
  toBidangRow,
  toSurveyRow,
  type BidangExisting,
  type SurveyForm,
  type SurveyStatus,
} from "@/lib/survey";
import { parseSurveyForm } from "@/lib/survey-schema";
import type { SurveyPhoto, SurveyPhotoView } from "@/lib/types";

const URL_TTL = 60 * 60;

function friendlySurveyError(err: { code?: string; message: string }): string {
  if (err.code === "42501" || /row-level security/i.test(err.message)) {
    return "Tidak punya akses untuk mengubah atau menghapus survey ini.";
  }
  if (err.code === "23505" || /duplicate key/i.test(err.message)) {
    return "Urutan bidang bentrok atau data ganda. Muat ulang halaman lalu coba lagi.";
  }
  if (err.code === "23514" || /check constraint/i.test(err.message)) {
    return "Data tidak valid. Periksa kembali ukuran, sisi, atau pilihan akses lift.";
  }
  if (err.code === "23503" || /foreign key/i.test(err.message)) {
    return "Data rujukan (survey, bidang, atau project) tidak ditemukan.";
  }
  return err.message;
}

async function removeStorageFiles(paths: (string | null | undefined)[]) {
  const clean = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (clean.length === 0) return;
  try {
    await createAdminClient().storage.from("photos").remove(clean);
  } catch {
    // Biarkan jika gagal hapus file fisik; row di DB sudah bersih.
  }
}

/**
 * Hapus file upload yang tidak tercatat di tabel survey_photos (path: surveys/<survey_id>/<photo_id>.jpg
 * dan _thumb.jpg). File yang masih dipakai di DB tidak disentuh.
 */
async function removeUnregisteredSurveyPhoto(surveyId: string, photoId: string) {
  if (!z.uuid().safeParse(surveyId).success || !z.uuid().safeParse(photoId).success) return;
  const { path, thumbPath } = surveyPhotoPaths(surveyId, photoId);
  const paths = [path, thumbPath];
  const db = createAdminClient();
  const [byPath, byThumb] = await Promise.all([
    db.from("survey_photos").select("id", { count: "exact", head: true }).in("path", paths),
    db.from("survey_photos").select("id", { count: "exact", head: true }).in("thumb_path", paths),
  ]);
  if (byPath.count !== 0 || byThumb.count !== 0) return;
  await removeStorageFiles(paths);
}

/** Simpan survey baru atau ubah survey + sinkron bidang (tanpa menghapus bidang yang tetap ada agar foto aman). */
export async function saveSurvey(
  surveyId: string | null,
  input: SurveyForm,
): Promise<{ id?: string; bidangIds?: string[]; status?: SurveyStatus; error?: string }> {
  const user = await getHubUser();
  if (!canWriteSurvey(user)) {
    return { error: "Akun ini tidak punya akses menulis survey." };
  }
  if (surveyId !== null && !z.uuid().safeParse(surveyId).success) {
    return { error: "Survey tidak valid." };
  }

  const parsed = parseSurveyForm(input);
  if ("error" in parsed) return { error: parsed.error };

  const surveyRow = toSurveyRow(parsed.data);
  const desired = parsed.data.bidang.map((b, i) => ({ id: b.id, ...toBidangRow(b, i + 1) }));
  const supabase = await createClient();

  if (surveyId === null) {
    const plan = planBidangSync([], desired, () => crypto.randomUUID());
    if ("error" in plan) return { error: plan.error };

    const { data: created, error: insErr } = await supabase
      .from("surveys")
      .insert({ ...surveyRow, created_by: user.id, spv_id: user.id })
      .select("id, status")
      .single();
    if (insErr || !created) {
      return { error: insErr ? friendlySurveyError(insErr) : "Gagal menyimpan survey." };
    }

    if (plan.insert.length > 0) {
      const { error: bidErr } = await supabase
        .from("survey_bidang")
        .insert(plan.insert.map((b) => ({ ...b, survey_id: created.id })));
      if (bidErr) {
        await supabase.from("surveys").delete().eq("id", created.id);
        return { error: friendlySurveyError(bidErr) };
      }
    }

    revalidatePath("/survey");
    refresh();
    afterResponse(() => notifySurveyBaru(created.id, user.id));
    return { id: created.id, bidangIds: plan.ids, status: created.status as SurveyStatus };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("surveys")
    .select("id, status, created_by, spv_id")
    .eq("id", surveyId)
    .maybeSingle();
  if (fetchErr) return { error: friendlySurveyError(fetchErr) };
  if (!existing) return { error: "Survey tidak ditemukan." };

  const access = surveyAccess(user, existing as { status: SurveyStatus; created_by: string | null; spv_id: string | null });
  if (!access.edit) {
    return { error: "Tidak punya akses mengubah survey ini." };
  }

  const { data: existingBidang, error: exBidErr } = await supabase
    .from("survey_bidang")
    .select("id, urut, nama, lebar_cm, tinggi_cm, sisi, kondisi, kondisi_lain, tinggi_lebih_3m, catatan")
    .eq("survey_id", surveyId)
    .order("urut");
  if (exBidErr) return { error: friendlySurveyError(exBidErr) };

  const plan = planBidangSync((existingBidang ?? []) as BidangExisting[], desired, () => crypto.randomUUID());
  if ("error" in plan) return { error: plan.error };

  let removedPhotoPaths: string[] = [];
  if (plan.remove.length > 0) {
    const { data: ph } = await supabase
      .from("survey_photos")
      .select("path, thumb_path")
      .in("bidang_id", plan.remove);
    removedPhotoPaths = (ph ?? []).flatMap((p) => [p.path, p.thumb_path]).filter((p): p is string => Boolean(p));
  }

  const { error: upErr } = await supabase.from("surveys").update(surveyRow).eq("id", surveyId);
  if (upErr) return { error: friendlySurveyError(upErr) };

  if (plan.remove.length > 0) {
    const { error } = await supabase
      .from("survey_bidang")
      .delete()
      .eq("survey_id", surveyId)
      .in("id", plan.remove);
    if (error) return { error: friendlySurveyError(error) };
  }

  // Urut dua tahap (+1000 dulu) karena tiap request PostgREST = satu transaksi; mencegah bentrok unique (survey_id, urut).
  if (plan.bump.length > 0) {
    const results = await Promise.all(
      plan.bump.map((b) =>
        supabase.from("survey_bidang").update({ urut: b.urut }).eq("id", b.id).eq("survey_id", surveyId),
      ),
    );
    const err = results.find((r) => r.error)?.error;
    if (err) return { error: friendlySurveyError(err) };
  }

  if (plan.update.length > 0) {
    const results = await Promise.all(
      plan.update.map((u) =>
        supabase.from("survey_bidang").update(u.row).eq("id", u.id).eq("survey_id", surveyId),
      ),
    );
    const err = results.find((r) => r.error)?.error;
    if (err) return { error: friendlySurveyError(err) };
  }

  if (plan.insert.length > 0) {
    const { error } = await supabase
      .from("survey_bidang")
      .insert(plan.insert.map((b) => ({ ...b, survey_id: surveyId })));
    if (error) return { error: friendlySurveyError(error) };
  }

  if (removedPhotoPaths.length > 0) {
    await removeStorageFiles(removedPhotoPaths);
  }

  const { data: after } = await supabase.from("surveys").select("status").eq("id", surveyId).maybeSingle();
  revalidatePath("/survey");
  revalidatePath(`/survey/${surveyId}`);
  revalidatePath(`/survey/${surveyId}/edit`);
  refresh();
  return {
    id: surveyId,
    bidangIds: plan.ids,
    status: (after?.status as SurveyStatus | undefined) ?? (existing.status as SurveyStatus),
  };
}

/** Hapus survey beserta bidang & foto (cascade di DB, file storage dihapus lewat admin client). */
export async function deleteSurvey(surveyId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!z.uuid().safeParse(surveyId).success) return { error: "Survey tidak valid." };

  const supabase = await createClient();
  const { data: survey } = await supabase
    .from("surveys")
    .select("id, status, created_by, spv_id")
    .eq("id", surveyId)
    .maybeSingle();
  if (!survey) return { error: "Survey tidak ditemukan." };

  const access = surveyAccess(user, survey as { status: SurveyStatus; created_by: string | null; spv_id: string | null });
  if (!access.remove) {
    return { error: "Tidak punya akses menghapus survey ini." };
  }

  const { data: bidangRows } = await supabase.from("survey_bidang").select("id").eq("survey_id", surveyId);
  const bidangIds = (bidangRows ?? []).map((b) => b.id as string);
  let photoPaths: (string | null)[] = [];
  if (bidangIds.length > 0) {
    const { data: photos } = await supabase
      .from("survey_photos")
      .select("path, thumb_path")
      .in("bidang_id", bidangIds);
    photoPaths = (photos ?? []).flatMap((p) => [p.path, p.thumb_path]);
  }

  const { data: deleted, error } = await supabase
    .from("surveys")
    .delete()
    .eq("id", surveyId)
    .select("id");
  if (error) return { error: friendlySurveyError(error) };
  if (!deleted?.length) return { error: "Tidak punya akses menghapus survey ini." };

  await removeStorageFiles(photoPaths);
  revalidatePath("/survey");
  redirect("/survey");
}

/** Tandai survey berstatus "baru" menjadi "dibaca" (admin / sales). */
export async function markSurveyRead(surveyId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canReviewSurvey(user)) {
    return { error: "Hanya admin atau sales yang bisa menandai survey dibaca." };
  }
  if (!z.uuid().safeParse(surveyId).success) return { error: "Survey tidak valid." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("surveys")
    .select("id, status")
    .eq("id", surveyId)
    .maybeSingle();
  if (!existing) return { error: "Survey tidak ditemukan." };
  if (existing.status !== "baru") {
    return { error: "Hanya survey berstatus Baru yang bisa ditandai dibaca." };
  }

  const { data: updated, error } = await supabase
    .from("surveys")
    .update({ status: "dibaca" })
    .eq("id", surveyId)
    .eq("status", "baru")
    .select("id");
  if (error) return { error: friendlySurveyError(error) };
  if (!updated?.length) return { error: "Status survey sudah berubah. Muat ulang halaman." };

  revalidatePath("/survey");
  revalidatePath(`/survey/${surveyId}`);
  refresh();
  return {};
}

/** Isi nomor QUO dan ubah status survey menjadi "quo" (admin / sales). */
export async function setSurveyQuo(surveyId: string, quoNo: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canReviewSurvey(user)) {
    return { error: "Hanya admin atau sales yang bisa mengisi No. QUO." };
  }
  if (!z.uuid().safeParse(surveyId).success) return { error: "Survey tidak valid." };

  const clean = quoNo.trim().toUpperCase();
  if (!clean) return { error: "Nomor QUO wajib diisi." };
  if (clean.length > 100) return { error: "Nomor QUO terlalu panjang (maks. 100 huruf)." };

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("surveys")
    .update({ status: "quo", quo_no: clean })
    .eq("id", surveyId)
    .select("id");
  if (error) return { error: friendlySurveyError(error) };
  if (!updated?.length) return { error: "Survey tidak ditemukan." };

  revalidatePath("/survey");
  revalidatePath(`/survey/${surveyId}`);
  refresh();
  return {};
}

/** Tautkan survey ke project yang ada, atau kosongkan (null) untuk melepas tautan (admin / sales). */
export async function linkSurveyProject(
  surveyId: string,
  projectId: string | null,
): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canReviewSurvey(user)) {
    return { error: "Hanya admin atau sales yang bisa menautkan project." };
  }
  if (!z.uuid().safeParse(surveyId).success) return { error: "Survey tidak valid." };

  const pid = projectId?.trim() || null;
  if (pid !== null && !z.uuid().safeParse(pid).success) {
    return { error: "Project tidak valid." };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("surveys")
    .update({ project_id: pid })
    .eq("id", surveyId)
    .select("id");
  if (error) return { error: friendlySurveyError(error) };
  if (!updated?.length) return { error: "Survey tidak ditemukan." };

  revalidatePath("/survey");
  revalidatePath(`/survey/${surveyId}`);
  refresh();
  return {};
}

export type NewSurveyPhoto = {
  id: string;
  surveyId: string;
  bidangId: string;
  path: string;
  thumbPath: string;
  width: number;
  height: number;
};

/** Daftarkan foto bidang ke tabel survey_photos setelah file selesai di-upload ke bucket photos. */
export async function registerSurveyPhoto(
  photo: NewSurveyPhoto,
): Promise<{ photo?: SurveyPhotoView; error?: string }> {
  const user = await getHubUser();
  if (
    !z.uuid().safeParse(photo.id).success ||
    !z.uuid().safeParse(photo.surveyId).success ||
    !z.uuid().safeParse(photo.bidangId).success
  ) {
    return { error: "Data foto tidak valid." };
  }

  const expected = surveyPhotoPaths(photo.surveyId, photo.id);
  if (photo.path !== expected.path || photo.thumbPath !== expected.thumbPath) {
    await removeUnregisteredSurveyPhoto(photo.surveyId, photo.id);
    return { error: "Path foto tidak valid." };
  }
  if (!canWriteSurvey(user)) {
    await removeUnregisteredSurveyPhoto(photo.surveyId, photo.id);
    return { error: "Akun ini tidak punya akses mengunggah foto survey." };
  }

  const supabase = await createClient();
  const { data: bidang } = await supabase
    .from("survey_bidang")
    .select("id, survey_id")
    .eq("id", photo.bidangId)
    .maybeSingle();
  if (!bidang || bidang.survey_id !== photo.surveyId) {
    await removeUnregisteredSurveyPhoto(photo.surveyId, photo.id);
    return { error: "Bidang tidak ditemukan di survey ini." };
  }

  const { data: inserted, error } = await supabase
    .from("survey_photos")
    .insert({
      id: photo.id,
      bidang_id: photo.bidangId,
      path: photo.path,
      thumb_path: photo.thumbPath,
      width: Math.max(1, Math.round(photo.width)),
      height: Math.max(1, Math.round(photo.height)),
      uploaded_by: user.id,
    })
    .select("id, bidang_id, path, thumb_path, width, height, uploaded_by, created_at")
    .single();
  if (error || !inserted) {
    await removeUnregisteredSurveyPhoto(photo.surveyId, photo.id);
    return { error: error ? friendlySurveyError(error) : "Gagal menyimpan data foto." };
  }

  const { data: signed } = await supabase.storage
    .from("photos")
    .createSignedUrls([photo.path, photo.thumbPath], URL_TTL);
  const byPath = new Map((signed ?? []).map((d) => [d.path, d.signedUrl] as const));

  revalidatePath(`/survey/${photo.surveyId}`);
  revalidatePath(`/survey/${photo.surveyId}/edit`);

  return {
    photo: {
      ...(inserted as SurveyPhoto),
      url: byPath.get(photo.path) ?? "",
      thumbUrl: byPath.get(photo.thumbPath) ?? byPath.get(photo.path) ?? "",
    },
  };
}

/** Bersihkan file storage jika upload gagal sebelum sempat didaftarkan. */
export async function discardSurveyUpload(surveyId: string, photoId: string): Promise<void> {
  await getHubUser();
  await removeUnregisteredSurveyPhoto(surveyId, photoId);
}

/** Hapus baris foto lewat client sesi (RLS), lalu hapus file fisik di storage lewat admin client. */
export async function deleteSurveyPhoto(photoId: string): Promise<{ error?: string }> {
  await getHubUser();
  if (!z.uuid().safeParse(photoId).success) return { error: "Foto tidak valid." };

  const supabase = await createClient();
  const { data: photo } = await supabase
    .from("survey_photos")
    .select("id, path, thumb_path, bidang:survey_bidang(survey_id)")
    .eq("id", photoId)
    .maybeSingle();
  if (!photo) return { error: "Foto tidak ditemukan." };

  const { data: deleted, error } = await supabase
    .from("survey_photos")
    .delete()
    .eq("id", photoId)
    .select("id");
  if (error) return { error: friendlySurveyError(error) };
  if (!deleted?.length) return { error: "Tidak punya akses menghapus foto ini." };

  await removeStorageFiles([photo.path, photo.thumb_path]);
  const surveyId = (photo.bidang as { survey_id?: string } | null)?.survey_id;
  if (surveyId) {
    revalidatePath(`/survey/${surveyId}`);
    revalidatePath(`/survey/${surveyId}/edit`);
  }
  refresh();
  return {};
}
