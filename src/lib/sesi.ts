// Sesi berakhir otomatis bila tidak dipakai. Cookie berisi "<waktu terakhir aktif>.<id baris audit_log>", ditambah ".s" kalau user
// memilih "Tetap masuk". Selama web dipakai, waktunya maju terus, jadi user yang aktif tidak pernah dipaksa login ulang.
export const SESI_COOKIE = "so_aktif";
export const IDLE_MENIT = 30;
/** Batas untuk "Tetap masuk": lewat jam makan siang dan rapat, tapi besok paginya login lagi (tercatat di log). */
export const SIMPAN_JAM = 8;

export const batasMenit = (simpan: boolean) => (simpan ? SIMPAN_JAM * 60 : IDLE_MENIT);

export const sesiCookie = (logId: number, now: number, simpan = false) => ({
  name: SESI_COOKIE,
  value: `${now}.${logId}${simpan ? ".s" : ""}`,
  // Tanpa maxAge: hilang saat browser ditutup.
  options: { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", ...(simpan && { maxAge: SIMPAN_JAM * 3600 }) },
});

/** Sesi yang masih aktif; null kalau tidak ada, rusak, atau sudah lewat batas. */
export function sesiAktif(value: string | undefined, now: number): { logId: number; simpan: boolean } | null {
  const m = /^(\d{13})\.(\d{1,15})(\.s)?$/.exec(value ?? "");
  if (!m) return null;
  const umur = now - Number(m[1]);
  const simpan = Boolean(m[3]);
  return umur >= -60_000 && umur <= batasMenit(simpan) * 60_000 ? { logId: Number(m[2]), simpan } : null;
}
