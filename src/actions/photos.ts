"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { aiEnabled, suggestTags } from "@/lib/ai-tags";
import { getHubUser, requireAdmin } from "@/lib/auth";
import { GALLERY_PAGE, getDesignTags, getPhotoPage } from "@/lib/data";
import { categoryFilter, isCategory, isTagged, type PhotoCategory } from "@/lib/photo-category";
import { isReadOnly, isSuperuser } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { PhotoView } from "@/lib/types";

export type NewPhoto = {
  id: string;
  projectId: string;
  path: string;
  thumbPath: string;
  width: number;
  height: number;
  takenAt: string | null;
  lat: number | null;
  lng: number | null;
  category: PhotoCategory | null;
};

/** Simpan data foto setelah file selesai di-upload ke storage dari HP. */
export async function registerPhoto(photo: NewPhoto): Promise<{ error?: string }> {
  const user = await getHubUser();
  const supabase = await createClient();
  if (isReadOnly(user)) {
    // File sudah terunggah ke storage sebelum action ini; hapus supaya tidak jadi yatim.
    await removeUnregistered(photo.projectId, photo.id);
    return { error: "Akun Owner hanya bisa melihat." };
  }

  const prefix = `${photo.projectId}/${photo.id}`;
  if (!photo.path.startsWith(prefix) || !photo.thumbPath.startsWith(prefix))
    return { error: "Path foto tidak valid." };

  // Foto After/Preview desain ikut tag desain project (kalau project belum punya tag, masuk antrean review).
  // Kategori lain tidak diberi tag.
  const category = isCategory(photo.category) ? photo.category : null;
  const { data: project } = await supabase
    .from("projects")
    .select("design_tags")
    .eq("id", photo.projectId)
    .single();
  const tags: string[] = isTagged(category) ? (project?.design_tags ?? []) : [];

  const { error } = await supabase.from("photos").insert({
    id: photo.id,
    tags,
    tags_reviewed: isTagged(category) ? tags.length > 0 : true,
    project_id: photo.projectId,
    path: photo.path,
    thumb_path: photo.thumbPath,
    width: photo.width,
    height: photo.height,
    taken_at: photo.takenAt,
    lat: photo.lat,
    lng: photo.lng,
    category,
    ai_status: aiEnabled() ? "pending" : "skipped",
    uploaded_by: user.id,
  });
  if (error) {
    // File sudah naik ke storage tapi barisnya gagal: hapus supaya tidak jadi file yatim.
    await removeUnregistered(photo.projectId, photo.id);
    return { error: error.message };
  }
  // Titik peta project yang masih kosong diisi trigger photos_fill_location.
  return {};
}

/**
 * Hapus file upload yang tidak tercatat di tabel photos (path standar uploader: <project>/<id>.jpg
 * dan _thumb.jpg). File yang masih dipakai baris photos tidak disentuh. Hapus file storage hanya
 * boleh admin (RLS), jadi lewat klien secret key.
 */
async function removeUnregistered(projectId: string, id: string) {
  if (!z.uuid().safeParse(projectId).success || !z.uuid().safeParse(id).success) return;
  const paths = [`${projectId}/${id}.jpg`, `${projectId}/${id}_thumb.jpg`];
  const db = createAdminClient();
  const [byPath, byThumb] = await Promise.all([
    db.from("photos").select("id", { count: "exact", head: true }).in("path", paths),
    db.from("photos").select("id", { count: "exact", head: true }).in("thumb_path", paths),
  ]);
  // Masih dipakai, atau ragu (query gagal): biarkan; sisanya kelihatan di scripts/cek-orphan.mjs.
  if (byPath.count !== 0 || byThumb.count !== 0) return;
  await db.storage.from("photos").remove(paths);
}

/** Upload gagal sebelum tercatat (mis. salah satu file gagal naik): buang file yang sempat masuk storage. */
export async function discardUpload(projectId: string, id: string): Promise<void> {
  await getHubUser();
  await removeUnregistered(projectId, id);
}

/** Minta AI menyarankan tag untuk satu foto. Aman dipanggil ulang. */
export async function tagPhoto(
  photoId: string,
): Promise<{ tags?: string[]; error?: string; skipped?: boolean }> {
  await getHubUser();
  // AI sengaja nonaktif (tanpa API key): tag diisi manual di /review.
  if (!aiEnabled()) return { skipped: true };

  const supabase = await createClient();
  const { data: photo } = await supabase
    .from("photos")
    .select("id, path")
    .eq("id", photoId)
    .single();
  if (!photo) return { error: "Foto tidak ditemukan." };

  try {
    const { data: blob, error } = await supabase.storage.from("photos").download(photo.path);
    if (error || !blob) throw new Error(error?.message ?? "Gagal unduh foto");
    const data = Buffer.from(await blob.arrayBuffer()).toString("base64");

    const result = await suggestTags({ data, mediaType: "image/jpeg" }, await getDesignTags());
    // SPV tidak boleh update tabel photos (RLS), jadi kolom ai_* diisi lewat RPC.
    const { error: upErr } = await supabase.rpc("set_ai_tags", {
      photo_id: photoId,
      suggested: result.tags,
      suggested_caption: result.caption,
    });
    if (upErr) throw new Error(upErr.message);
    return { tags: result.tags };
  } catch (e) {
    await supabase.rpc("set_ai_tags", { photo_id: photoId, suggested: null, suggested_caption: null });
    return { error: e instanceof Error ? e.message : "Gagal menandai foto" };
  }
}

/** Raka mengoreksi/menyetujui tag satu foto. */
export async function reviewPhoto(
  photoId: string,
  tags: string[],
  caption: string,
  category: PhotoCategory | null,
) {
  await requireAdmin();
  const supabase = await createClient();
  const cat = isCategory(category) ? category : null;
  await supabase
    .from("photos")
    .update({
      tags: isTagged(cat) ? tags : [],
      caption: caption.trim() || null,
      category: cat,
      tags_reviewed: true,
      tags_custom: isTagged(cat),
    })
    .eq("id", photoId);
  refresh();
}

/**
 * Siapa boleh membetulkan foto: superuser, atau pengisi yang fotonya di-flag (selama flag masih terbuka).
 * Pengisi tidak punya hak update di tabel photos, jadi perubahan lewat klien secret key.
 */
async function photoFixer(photoId: string) {
  const user = await getHubUser();
  const admin = isSuperuser(user);
  const supabase = await createClient();
  const { data: flags } = await supabase
    .from("flags")
    .select("id")
    .eq("target_type", "photo")
    .eq("target_id", photoId)
    .eq("assignee", user.id)
    .is("resolved_at", null);
  const flagIds = (flags ?? []).map((f) => f.id as string);
  if (!admin && flagIds.length === 0) return null;
  return { admin, flagIds };
}

export type PhotoEdit = { category: PhotoCategory | null; projectId: string; tags?: string[] };

/** Betulkan kategori / project (dan tag, khusus superuser) satu foto. */
export async function editPhoto(photoId: string, edit: PhotoEdit): Promise<{ error?: string }> {
  const fixer = await photoFixer(photoId);
  if (!fixer) return { error: "Tidak punya akses mengubah foto ini." };
  const db = createAdminClient();
  const { data: photo } = await db.from("photos").select("project_id, tags_custom").eq("id", photoId).single();
  if (!photo) return { error: "Foto tidak ditemukan." };

  const category = isCategory(edit.category) ? edit.category : null;
  const projectId = edit.projectId || photo.project_id;
  const patch: Record<string, unknown> = { category };
  const { data: project } = await db.from("projects").select("design_tags").eq("id", projectId).single();
  if (!project) return { error: "Project tujuan tidak ditemukan." };

  if (!isTagged(category)) {
    // Selain After/Preview desain: tanpa tag desain.
    Object.assign(patch, { tags: [], tags_reviewed: true, tags_custom: false });
  } else if (fixer.admin && edit.tags) {
    Object.assign(patch, { tags: edit.tags, tags_reviewed: true, tags_custom: true });
  } else if (!photo.tags_custom) {
    // Ikut tag desain project (baru), kecuali tag-nya sudah dikoreksi manual.
    const tags: string[] = project.design_tags ?? [];
    Object.assign(patch, { tags, tags_reviewed: tags.length > 0 });
  }

  if (projectId !== photo.project_id) {
    patch.project_id = projectId;
    await db.from("flags").update({ project_id: projectId }).eq("target_id", photoId);
  }

  const { error } = await db.from("photos").update(patch).eq("id", photoId);
  if (error) return { error: error.message };
  // Pengisi sudah membetulkan: flag-nya otomatis selesai.
  if (fixer.flagIds.length)
    await db.from("flags").update({ resolved_at: new Date().toISOString() }).in("id", fixer.flagIds);
  refresh();
  return {};
}

export async function deletePhoto(photoId: string): Promise<{ error?: string }> {
  const fixer = await photoFixer(photoId);
  if (!fixer) return { error: "Tidak punya akses menghapus foto ini." };
  const db = createAdminClient();
  const { data: photo } = await db
    .from("photos")
    .select("path, thumb_path")
    .eq("id", photoId)
    .single();
  if (!photo) return { error: "Foto tidak ditemukan." };
  // Row dulu, baru file: kalau hapus file gagal, sisanya file yatim, bukan foto rusak di galeri.
  const { error } = await db.from("photos").delete().eq("id", photoId);
  if (error) return { error: error.message };
  await db.storage.from("photos").remove([photo.path, photo.thumb_path]);
  await db
    .from("flags")
    .update({ resolved_at: new Date().toISOString() })
    .eq("target_id", photoId)
    .is("resolved_at", null);
  refresh();
  return {};
}

const galleryPage = z.object({
  tag: z.string().max(100).optional(),
  kat: z.string().max(50).optional(),
  offset: z.number().int().min(0).max(100_000),
  limit: z.number().int().min(1).max(1000),
});

/** "Muat lagi" di galeri: foto sesudah `offset` dengan filter yang sama seperti halaman pertama. */
export async function loadGalleryPhotos(
  filter: { tag?: string; kat?: string },
  offset: number,
  limit: number = GALLERY_PAGE,
): Promise<{ photos: PhotoView[]; more: boolean }> {
  await getHubUser();
  const input = galleryPage.safeParse({ ...filter, offset, limit });
  if (!input.success) return { photos: [], more: false };
  const { tag, kat } = input.data;
  return getPhotoPage({ tag, categories: categoryFilter(kat) }, input.data.offset, input.data.limit);
}
