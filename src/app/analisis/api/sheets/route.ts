import { gagal, izinAnalisis, json } from "@/lib/analisis-api";
import { catat } from "@/lib/log";
import { type Sel, bolehBaca, bolehTulis, catatanTulis, kotak, tampil } from "@/lib/sheets-rules";
import { createAdminClient } from "@/lib/supabase/admin";

/** Baca/tulis data halaman Analisis di database (struktur sama dengan sheet), terbatas pada daftar di sheets-rules.ts. */
export async function POST(request: Request) {
  const izin = await izinAnalisis(request);
  if (izin.tolak) return izin.tolak;
  const b = (await request.json().catch(() => null)) as { op?: string; sheet?: string; range?: string; values?: unknown; ref?: unknown } | null;
  const sheet = String(b?.sheet ?? ""), range = String(b?.range ?? "");
  if (b?.op !== "tulis") {
    if (!bolehBaca(sheet, range)) return gagal("Range not allowed.", 400);
    const { tab, r1, k1, r2, k2 } = kotak(range);
    const { data, error } = await izin.supabase.rpc("analisis_baca", { p_tab: tab, r1, k1, r2, k2 });
    if (error) console.error("analisis_baca:", error.message);
    return error ? gagal("Could not read the data. Try again.", 502) : json({ values: data });
  }
  if (!bolehTulis(sheet, range, b.values)) return gagal("Range not allowed.", 400);
  const values = b.values as Sel[][], ref = String(b.ref ?? "").slice(0, 80), { tab, r1, k1 } = kotak(range);
  const { data: baris, error } = await createAdminClient().rpc("analisis_simpan", {
    p_tab: tab, p_baris: r1, p_kolom: k1, p_nilai: values, p_tampil: tampil(range, values), p_ref: ref, p_oleh: izin.userId,
  });
  if (error) {
    console.error("analisis_simpan:", error.message);
    return gagal("Not saved. Try again.", 502);
  }
  if (baris === null) return gagal(`${ref || "This quotation"} is no longer in the CRM list. Reload and try again.`, 409);
  await catat(izin.userId, "ubah", catatanTulis(range, values, ref));
  return json({ ok: true });
}
