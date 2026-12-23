import "server-only";
import { cookies } from "next/headers";
import { SESI_COOKIE, SIMPAN_JAM, sesiCookie } from "./sesi";
import { createAdminClient } from "./supabase/admin";

/** Catat satu perubahan data. Gagal mencatat tidak membatalkan perubahannya. */
export async function catat(userId: string, jenis: "simpan" | "ubah" | "hapus", catatan: string) {
  const { error } = await createAdminClient().from("audit_log").insert({ user_id: userId, jenis, catatan: catatan.slice(0, 200) });
  if (error) console.error("audit_log gagal", error.message);
}

/** Dipanggil sesudah login berhasil. */
export async function mulaiSesi(userId: string, simpan = false) {
  const { data, error } = await createAdminClient()
    .from("audit_log")
    .insert({ user_id: userId, jenis: "sesi", last_seen_at: new Date().toISOString(), catatan: simpan ? `tetap masuk ${SIMPAN_JAM} jam` : null })
    .select("id")
    .single();
  if (error) console.error("log login gagal", error.message);
  const c = sesiCookie(data?.id ?? 0, Date.now(), simpan);
  (await cookies()).set(c.name, c.value, c.options);
}

const idSesi = async () => Number((await cookies()).get(SESI_COOKIE)?.value.split(".")[1]) || 0;

export async function sentuhSesi(userId: string) {
  await createAdminClient().from("audit_log").update({ last_seen_at: new Date().toISOString() })
    .eq("id", await idSesi()).eq("user_id", userId).eq("jenis", "sesi");
}

export async function akhiriSesi(userId: string) {
  const now = new Date().toISOString();
  await createAdminClient().from("audit_log").update({ last_seen_at: now, logout_at: now })
    .eq("id", await idSesi()).eq("user_id", userId).eq("jenis", "sesi");
  (await cookies()).delete(SESI_COOKIE);
}
