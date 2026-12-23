import "server-only";
import { gunzipSync } from "node:zlib";
import { cacheLife } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { type Baris, type Dataset, type Kelompok, type Tabel, susunTabel } from "./tabel";

const PERLU = ["so", "quo", "ro", "so_lines", "drafts", "luar_accurate"] as const;

/** Isi dataset (base64 gzip) per versi, disimpan di cache server seperti halaman Analisis. Dipanggil sesudah hak user diperiksa. */
async function isiDataset(baris: number, id: string, versi: string) {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 7 * 86_400, expire: 30 * 86_400 });
  const { data, error } = await createAdminClient().from("analisis_sheet").select("sel").eq("tab", "Data").eq("baris", baris).single();
  if (error || data.sel[0] !== id) throw new Error(`dataset ${id} ${versi} gagal dibaca: ${error?.message ?? "baris bergeser"}`);
  return (data.sel as string[]).slice(3).map((x) => x.replace(/^z/, "")).join("");
}

let ingat: { kunci: string; dataset: Dataset } | null = null;

/** Semua tabel untuk AI + tanggal datanya. `supabase` = sesi user, jadi RLS ikut memeriksa haknya. */
export async function dataAi(supabase: SupabaseClient): Promise<{ tabel: Tabel; per: string }> {
  const [versi, kelompok, crm, target] = await Promise.all([
    supabase.rpc("analisis_baca", { p_tab: "Data", r1: 1, k1: 1, r2: 20, k2: 2 }),
    supabase.from("analisis_kelompok").select("label, quos, nama, diubah"),
    supabase.from("analisis_crm").select("quo_no, nama_client, nama_project, client_status, client_type, consultant, source, leads_status, quo_status, termin, closed, last_follow_up").limit(5000),
    supabase.rpc("analisis_baca", { p_tab: "Target", r1: 1, k1: 1, r2: 200, k2: 5 }),
  ]);
  const salah = versi.error ?? kelompok.error ?? crm.error ?? target.error;
  if (salah) throw new Error(salah.message);
  const daftar = (versi.data as string[][]).map((r, i) => ({ baris: i + 1, id: r[0], versi: r[1] }));
  const kunci = PERLU.map((id) => daftar.find((x) => x.id === id)?.versi ?? "").join();
  if (ingat?.kunci !== kunci) {
    const isi = await Promise.all(PERLU.map(async (id) => {
      const x = daftar.find((y) => y.id === id);
      if (!x) throw new Error(`dataset ${id} tidak ada`);
      return [id, JSON.parse(gunzipSync(Buffer.from(await isiDataset(x.baris, id, x.versi), "base64")).toString("utf8")) as Baris[]] as const;
    }));
    ingat = { kunci, dataset: Object.fromEntries(isi) as Dataset };
  }
  const v = /^v(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(kunci);
  return {
    tabel: susunTabel(ingat.dataset, kelompok.data as Kelompok[], crm.data as Baris[], target.data as string[][]),
    per: v ? `${v[1]}-${v[2]}-${v[3]} ${v[4]}:${v[5]} WIB` : kunci.split(",")[0],
  };
}
