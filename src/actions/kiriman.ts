"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { type KirimanIsi, kirimanSchema } from "@/lib/kiriman";
import { catat } from "@/lib/log";
import { canSeeOperasional } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

const GAGAL = "Gagal menyimpan. Coba lagi.";

/** Tambah (id null) atau ubah satu kiriman. RLS memeriksa haknya sekali lagi. */
export async function simpanKiriman(id: string | null, isi: KirimanIsi): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!canSeeOperasional(user)) return { error: "Akun ini tidak punya akses." };
  if (id !== null && !z.uuid().safeParse(id).success) return { error: "Kiriman tidak ditemukan." };
  const p = kirimanSchema.safeParse(isi);
  if (!p.success) return { error: p.error.issues[0].message };
  const t = (await createClient()).from("kiriman");
  const { data, error } = await (id ? t.update(p.data).eq("id", id) : t.insert(p.data)).select("id");
  if (error || !data?.length) return { error: error ? GAGAL : "Kiriman ini sudah dihapus." };
  await catat(user.id, "simpan", `Kiriman ${p.data.penerima} ${id ? "diubah" : "ditambah"}`);
  refresh();
  return {};
}

export async function hapusKiriman(id: string): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!canSeeOperasional(user) || !z.uuid().safeParse(id).success) return { error: "Akun ini tidak punya akses." };
  const { data, error } = await (await createClient()).from("kiriman").delete().eq("id", id).select("penerima");
  if (error) return { error: "Gagal menghapus. Coba lagi." };
  if (data?.length) await catat(user.id, "hapus", `Kiriman ${data[0].penerima} dihapus`);
  refresh();
  return {};
}
