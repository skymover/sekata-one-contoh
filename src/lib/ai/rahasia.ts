import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type Nama = "AI_API_KEY" | "ACCURATE_API_TOKEN" | "ACCURATE_SIGNATURE_SECRET";
let isi: Partial<Record<Nama, string>> = {}, sampai = 0;

/** Ambil kunci dari Supabase Vault (disimpan 10 menit di memori server). Panggil sekali di awal request. */
export async function siapkanRahasia() {
  if (Date.now() < sampai) return;
  const { data, error } = await createAdminClient().rpc("rahasia_ai");
  if (error) { console.error("rahasia_ai:", error.message); return; } // pakai yang lama kalau ada
  isi = data ?? {}; sampai = Date.now() + 10 * 60_000;
}
export const rahasia = (n: Nama) => isi[n] ?? "";
