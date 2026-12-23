"use server";

import { randomBytes } from "node:crypto";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getHubUser } from "@/lib/auth";
import {
  hashToken,
  katalogPhotoPaths,
  katalogThumbPath,
  parseNilaiTeks,
  toMaterialRow,
  toRiwayatRow,
  type MaterialForm,
  type MaterialPriceForm,
  type RiwayatForm,
  type SellPriceForm,
} from "@/lib/katalog";
import {
  katalogLinkSchema,
  parseMaterialForm,
  parseMaterialPriceForm,
  parseRiwayatForm,
  parseSellPriceForm,
} from "@/lib/katalog-schema";
import { canAddRiwayat, canEditKatalog, canEditRiwayat } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { KatalogLinkItem } from "@/lib/types";

function friendlyKatalogError(err: { code?: string; message: string }, context?: string): string {
  if (err.code === "42501" || /row-level security/i.test(err.message)) {
    return "Tidak punya akses untuk mengubah data ini.";
  }
  if (err.code === "23505" || /duplicate key/i.test(err.message)) {
    if (context === "sell_price") return "Label harga sudah dipakai pada kelompok ini.";
    if (context === "material") return "Slug material sudah dipakai. Pilih slug lain.";
    return "Data duplikat sudah ada.";
  }
  if (err.code === "23514" || /check constraint/i.test(err.message)) {
    return "Data tidak valid. Periksa kembali isian atau format yang dimasukkan.";
  }
  if (err.code === "23503" || /foreign key/i.test(err.message)) {
    return "Data rujukan tidak ditemukan.";
  }
  return err.message;
}

async function removeStorageFiles(paths: (string | null | undefined)[]) {
  const clean = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (clean.length === 0) return;
  try {
    await createAdminClient().storage.from("photos").remove(clean);
  } catch {
    // Biarkan jika hapus file fisik gagal; baris DB sudah diperbarui/terhapus.
  }
}

async function removeReplacedMaterialPhoto(oldFotoPath: string | null | undefined, currentMaterialId?: string) {
  if (!oldFotoPath || !oldFotoPath.startsWith("katalog/")) return;
  const admin = createAdminClient();
  let q = admin.from("materials").select("id", { count: "exact", head: true }).eq("foto_path", oldFotoPath);
  if (currentMaterialId) q = q.neq("id", currentMaterialId);
  const { count } = await q;
  if (count !== 0) return;
  await removeStorageFiles([oldFotoPath, katalogThumbPath(oldFotoPath)]);
}

/** Bersihkan file upload foto katalog yang belum tercatat di tabel materials. */
export async function discardKatalogUpload(slug: string, photoId: string): Promise<void> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return;
  if (!slug || !z.uuid().safeParse(photoId).success) return;
  const { path, thumbPath } = katalogPhotoPaths(slug, photoId);
  const { count } = await createAdminClient()
    .from("materials")
    .select("id", { count: "exact", head: true })
    .eq("foto_path", path);
  if (count !== 0) return;
  await removeStorageFiles([path, thumbPath]);
}

/** Simpan material baru atau ubah material yang sudah ada (admin). */
export async function saveMaterial(
  materialId: string | null,
  input: MaterialForm,
): Promise<{ id?: string; slug?: string; error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) {
    return { error: "Hanya admin yang dapat mengelola data material." };
  }
  if (materialId !== null && !z.uuid().safeParse(materialId).success) {
    return { error: "Material tidak valid." };
  }

  const parsed = parseMaterialForm(input);
  if ("error" in parsed) return { error: parsed.error };

  const row = toMaterialRow(parsed.data);
  const supabase = await createClient();

  if (materialId === null) {
    const slug = parsed.data.slug.trim();
    if (row.foto_path && !row.foto_path.startsWith(`katalog/${slug}/`)) {
      return { error: "Path foto tidak cocok dengan slug material." };
    }
    const { data: created, error } = await supabase
      .from("materials")
      .insert({ ...row, slug })
      .select("id, slug")
      .single();
    if (error || !created) {
      return { error: error ? friendlyKatalogError(error, "material") : "Gagal menyimpan material." };
    }
    revalidatePath("/katalog");
    refresh();
    return { id: created.id, slug: created.slug };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("materials")
    .select("id, slug, foto_path")
    .eq("id", materialId)
    .maybeSingle();
  if (fetchErr) return { error: friendlyKatalogError(fetchErr, "material") };
  if (!existing) return { error: "Material tidak ditemukan." };

  if (row.foto_path && !row.foto_path.startsWith(`katalog/${existing.slug}/`)) {
    return { error: "Path foto tidak cocok dengan slug material." };
  }

  const { data: updated, error: upErr } = await supabase
    .from("materials")
    .update(row)
    .eq("id", materialId)
    .select("id, slug");
  if (upErr) return { error: friendlyKatalogError(upErr, "material") };
  if (!updated?.length) return { error: "Tidak punya akses mengubah material ini." };

  if (existing.foto_path && existing.foto_path !== row.foto_path) {
    await removeReplacedMaterialPhoto(existing.foto_path, materialId);
  }

  revalidatePath("/katalog");
  revalidatePath(`/katalog/${existing.slug}`);
  revalidatePath(`/katalog/${existing.slug}/edit`);
  refresh();
  return { id: existing.id, slug: existing.slug };
}

/** Perbarui foto_path setelah upload pada material yang baru dibuat (admin). */
export async function setMaterialPhoto(materialId: string, fotoPath: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Tidak punya akses mengubah foto material." };
  if (!z.uuid().safeParse(materialId).success) return { error: "Material tidak valid." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("materials")
    .select("id, slug, foto_path")
    .eq("id", materialId)
    .maybeSingle();
  if (!existing) return { error: "Material tidak ditemukan." };
  if (!fotoPath.startsWith(`katalog/${existing.slug}/`) || !fotoPath.endsWith(".jpg")) {
    return { error: "Path foto tidak valid." };
  }

  const { data: updated, error } = await supabase
    .from("materials")
    .update({ foto_path: fotoPath })
    .eq("id", materialId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!updated?.length) return { error: "Tidak punya akses mengubah foto material." };

  if (existing.foto_path && existing.foto_path !== fotoPath) {
    await removeReplacedMaterialPhoto(existing.foto_path, materialId);
  }

  revalidatePath("/katalog");
  revalidatePath(`/katalog/${existing.slug}`);
  revalidatePath(`/katalog/${existing.slug}/edit`);
  refresh();
  return {};
}

/** Aktifkan / nonaktifkan material (admin). */
export async function toggleMaterialAktif(materialId: string, aktif: boolean): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat mengubah status material." };
  if (!z.uuid().safeParse(materialId).success) return { error: "Material tidak valid." };

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("materials")
    .update({ aktif })
    .eq("id", materialId)
    .select("id, slug");
  if (error) return { error: friendlyKatalogError(error) };
  if (!updated?.length) return { error: "Material tidak ditemukan atau tidak punya akses." };

  revalidatePath("/katalog");
  revalidatePath(`/katalog/${updated[0].slug}`);
  refresh();
  return {};
}

/** Hapus material (cascade riwayat + harga modal; hapus file foto dari storage). */
export async function deleteMaterial(materialId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat menghapus material." };
  if (!z.uuid().safeParse(materialId).success) return { error: "Material tidak valid." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("materials")
    .select("id, slug, foto_path")
    .eq("id", materialId)
    .maybeSingle();
  if (!existing) return { error: "Material tidak ditemukan." };

  const { data: deleted, error } = await supabase
    .from("materials")
    .delete()
    .eq("id", materialId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!deleted?.length) return { error: "Tidak punya akses menghapus material ini." };

  await removeReplacedMaterialPhoto(existing.foto_path);
  revalidatePath("/katalog");
  redirect("/katalog");
}

// ---------------------------------------------------------------------------
// Riwayat test print / pemakaian
// ---------------------------------------------------------------------------

/** Tambah atau ubah satu baris riwayat (admin / design / sales sesuai kepemilikan). */
export async function saveRiwayat(
  materialId: string,
  riwayatId: string | null,
  input: RiwayatForm,
): Promise<{ id?: string; error?: string }> {
  const user = await getHubUser();
  if (!canAddRiwayat(user)) {
    return { error: "Akun ini tidak punya akses menambah atau mengubah riwayat." };
  }
  if (!z.uuid().safeParse(materialId).success) return { error: "Material tidak valid." };
  if (riwayatId !== null && !z.uuid().safeParse(riwayatId).success) return { error: "Riwayat tidak valid." };

  const parsed = parseRiwayatForm(input);
  if ("error" in parsed) return { error: parsed.error };

  const row = toRiwayatRow(parsed.data, parsed.parsedDate);
  const supabase = await createClient();

  const { data: mat } = await supabase.from("materials").select("id, slug").eq("id", materialId).maybeSingle();
  if (!mat) return { error: "Material tidak ditemukan." };

  if (riwayatId === null) {
    const { data: created, error } = await supabase
      .from("material_history")
      .insert({ ...row, material_id: materialId })
      .select("id")
      .single();
    if (error || !created) {
      return { error: error ? friendlyKatalogError(error) : "Gagal menyimpan riwayat." };
    }
    revalidatePath(`/katalog/${mat.slug}`);
    refresh();
    return { id: created.id };
  }

  const { data: existing } = await supabase
    .from("material_history")
    .select("id, created_by, material_id")
    .eq("id", riwayatId)
    .maybeSingle();
  if (!existing || existing.material_id !== materialId) return { error: "Riwayat tidak ditemukan." };
  if (!canEditRiwayat(user, existing)) {
    return { error: "Tidak punya akses mengubah riwayat milik orang lain." };
  }

  const { data: updated, error } = await supabase
    .from("material_history")
    .update(row)
    .eq("id", riwayatId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!updated?.length) return { error: "Tidak punya akses mengubah riwayat ini." };

  revalidatePath(`/katalog/${mat.slug}`);
  refresh();
  return { id: riwayatId };
}

export async function deleteRiwayat(riwayatId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canAddRiwayat(user)) return { error: "Tidak punya akses menghapus riwayat." };
  if (!z.uuid().safeParse(riwayatId).success) return { error: "Riwayat tidak valid." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("material_history")
    .select("id, created_by, material:materials(slug)")
    .eq("id", riwayatId)
    .maybeSingle();
  if (!existing) return { error: "Riwayat tidak ditemukan." };
  if (!canEditRiwayat(user, existing)) {
    return { error: "Tidak punya akses menghapus riwayat milik orang lain." };
  }

  const { data: deleted, error } = await supabase
    .from("material_history")
    .delete()
    .eq("id", riwayatId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!deleted?.length) return { error: "Tidak punya akses menghapus riwayat ini." };

  const slug = (existing.material as { slug?: string } | null)?.slug;
  if (slug) revalidatePath(`/katalog/${slug}`);
  refresh();
  return {};
}

// ---------------------------------------------------------------------------
// Harga modal / supplier (admin saja untuk tulis)
// ---------------------------------------------------------------------------

export async function saveMaterialPrice(
  materialId: string,
  priceId: string | null,
  input: MaterialPriceForm,
): Promise<{ id?: string; error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat mengelola harga modal." };
  if (!z.uuid().safeParse(materialId).success) return { error: "Material tidak valid." };
  if (priceId !== null && !z.uuid().safeParse(priceId).success) return { error: "Baris harga tidak valid." };

  const parsed = parseMaterialPriceForm(input);
  if ("error" in parsed) return { error: parsed.error };

  const { nilai, satuan } = parseNilaiTeks(parsed.data.nilaiTeks);
  const urutNum = Number.parseInt(parsed.data.urut || "0", 10);
  const row = {
    label: parsed.data.label.trim(),
    nilai_teks: parsed.data.nilaiTeks.trim(),
    nilai,
    satuan,
    sumber: parsed.data.sumber.trim() || null,
    urut: Number.isFinite(urutNum) ? urutNum : 0,
    updated_by: user.id,
  };

  const supabase = await createClient();
  const { data: mat } = await supabase.from("materials").select("id, slug").eq("id", materialId).maybeSingle();
  if (!mat) return { error: "Material tidak ditemukan." };

  if (priceId === null) {
    const { data: created, error } = await supabase
      .from("material_prices")
      .insert({ ...row, material_id: materialId })
      .select("id")
      .single();
    if (error || !created) return { error: error ? friendlyKatalogError(error) : "Gagal menyimpan harga modal." };
    revalidatePath(`/katalog/${mat.slug}`);
    refresh();
    return { id: created.id };
  }

  const { data: updated, error } = await supabase
    .from("material_prices")
    .update(row)
    .eq("id", priceId)
    .eq("material_id", materialId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!updated?.length) return { error: "Baris harga tidak ditemukan atau tidak punya akses." };

  revalidatePath(`/katalog/${mat.slug}`);
  refresh();
  return { id: priceId };
}

export async function moveMaterialPrice(
  materialId: string,
  priceId: string,
  direction: -1 | 1,
): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat mengurutkan harga modal." };
  if (!z.uuid().safeParse(materialId).success || !z.uuid().safeParse(priceId).success) {
    return { error: "Data tidak valid." };
  }

  const supabase = await createClient();
  const { data: mat } = await supabase.from("materials").select("id, slug").eq("id", materialId).maybeSingle();
  if (!mat) return { error: "Material tidak ditemukan." };

  const { data: rows, error: listErr } = await supabase
    .from("material_prices")
    .select("id")
    .eq("material_id", materialId)
    .order("urut")
    .order("id");
  if (listErr) return { error: friendlyKatalogError(listErr) };

  const ids = (rows ?? []).map((r) => r.id as string);
  const idx = ids.indexOf(priceId);
  const target = idx + direction;
  if (idx === -1 || target < 0 || target >= ids.length) return {};

  [ids[idx], ids[target]] = [ids[target], ids[idx]];
  const updates = await Promise.all(
    ids.map((id, i) =>
      supabase
        .from("material_prices")
        .update({ urut: i + 1, updated_by: user.id })
        .eq("id", id)
        .eq("material_id", materialId),
    ),
  );
  const err = updates.find((r) => r.error)?.error;
  if (err) return { error: friendlyKatalogError(err) };

  revalidatePath(`/katalog/${mat.slug}`);
  refresh();
  return {};
}

export async function deleteMaterialPrice(priceId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat menghapus harga modal." };
  if (!z.uuid().safeParse(priceId).success) return { error: "Baris harga tidak valid." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("material_prices")
    .select("id, material:materials(slug)")
    .eq("id", priceId)
    .maybeSingle();
  if (!existing) return { error: "Baris harga tidak ditemukan." };

  const { data: deleted, error } = await supabase
    .from("material_prices")
    .delete()
    .eq("id", priceId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!deleted?.length) return { error: "Tidak punya akses menghapus harga modal." };

  const slug = (existing.material as { slug?: string } | null)?.slug;
  if (slug) revalidatePath(`/katalog/${slug}`);
  refresh();
  return {};
}

// ---------------------------------------------------------------------------
// Harga jual / preset kalkulator (admin saja untuk tulis)
// ---------------------------------------------------------------------------

export async function saveSellPrice(
  priceId: string | null,
  input: SellPriceForm,
): Promise<{ id?: string; error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat mengelola harga jual." };
  if (priceId !== null && !z.uuid().safeParse(priceId).success) return { error: "Baris harga tidak valid." };

  const parsed = parseSellPriceForm(input);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const payload = { ...parsed.data, updated_by: user.id };

  if (priceId === null) {
    const { data: created, error } = await supabase
      .from("sell_prices")
      .insert(payload)
      .select("id")
      .single();
    if (error || !created) {
      return { error: error ? friendlyKatalogError(error, "sell_price") : "Gagal menyimpan harga jual." };
    }
    revalidatePath("/katalog/harga");
    refresh();
    return { id: created.id };
  }

  const { data: updated, error } = await supabase
    .from("sell_prices")
    .update(payload)
    .eq("id", priceId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error, "sell_price") };
  if (!updated?.length) return { error: "Harga jual tidak ditemukan atau tidak punya akses." };

  revalidatePath("/katalog/harga");
  refresh();
  return { id: priceId };
}

export async function deleteSellPrice(priceId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat menghapus harga jual." };
  if (!z.uuid().safeParse(priceId).success) return { error: "Baris harga tidak valid." };

  const supabase = await createClient();
  const { data: deleted, error } = await supabase
    .from("sell_prices")
    .delete()
    .eq("id", priceId)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!deleted?.length) return { error: "Harga jual tidak ditemukan atau tidak punya akses." };

  revalidatePath("/katalog/harga");
  refresh();
  return {};
}

// ---------------------------------------------------------------------------
// Link mode klien (admin saja)
// ---------------------------------------------------------------------------

export async function createKatalogLink(input: {
  label: string;
  expiresAt: string;
}): Promise<{ token?: string; link?: KatalogLinkItem; error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat membuat link klien." };

  const parsed = katalogLinkSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let expiresIso: string | null = null;
  if (parsed.data.expiresAt) {
    const raw = parsed.data.expiresAt;
    const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59+07:00`) : new Date(raw);
    if (Number.isNaN(d.getTime())) return { error: "Tanggal kedaluwarsa tidak valid." };
    expiresIso = d.toISOString();
  }

  const token = randomBytes(32).toString("base64url");
  const tokenSha256 = await hashToken(token);

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("katalog_links")
    .insert({
      token_sha256: tokenSha256,
      label: parsed.data.label,
      expires_at: expiresIso,
      created_by: user.id,
    })
    .select("id, label, expires_at, revoked_at, created_by, created_at, last_used_at, creator:profiles!katalog_links_created_by_fkey(full_name)")
    .single();
  if (error || !created) {
    return { error: error ? friendlyKatalogError(error) : "Gagal membuat link klien." };
  }

  revalidatePath("/katalog/link");
  refresh();
  return { token, link: created as unknown as KatalogLinkItem };
}

export async function revokeKatalogLink(linkId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!canEditKatalog(user)) return { error: "Hanya admin yang dapat mencabut link klien." };
  if (!z.uuid().safeParse(linkId).success) return { error: "Link tidak valid." };

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("katalog_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", linkId)
    .is("revoked_at", null)
    .select("id");
  if (error) return { error: friendlyKatalogError(error) };
  if (!updated?.length) return { error: "Link tidak ditemukan atau sudah dicabut." };

  revalidatePath("/katalog/link");
  refresh();
  return {};
}
