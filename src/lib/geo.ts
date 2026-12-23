/** Lokasi HP saat ini (izin diminta browser). Dipakai kalau foto dari kamera tidak membawa GPS di EXIF
 *  (iPhone/Safari membuang GPS dari foto kamera yang diunggah lewat browser). */
export type Fix = { lat: number; lng: number; accuracy: number };

/** Batas akurasi: lebih kasar dari ini (mis. lokasi dari jaringan seluler) tidak dipakai sebagai lokasi foto. */
export const MAX_ACCURACY_M = 150;

export type FixResult = { fix: Fix } | { error: "ditolak" | "gagal" | "tidak-didukung" | "kurang-akurat" };

export function getFix(timeoutMs = 15000): Promise<FixResult> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve({ error: "tidak-didukung" });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (accuracy > MAX_ACCURACY_M) return resolve({ error: "kurang-akurat" });
        resolve({
          fix: { lat: Number(latitude.toFixed(6)), lng: Number(longitude.toFixed(6)), accuracy: Math.round(accuracy) },
        });
      },
      (err) => resolve({ error: err.code === err.PERMISSION_DENIED ? "ditolak" : "gagal" }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

export const FIX_ERROR_TEXT: Record<Exclude<FixResult, { fix: Fix }>["error"], string> = {
  ditolak: "izin lokasi ditolak",
  gagal: "lokasi HP tidak didapat",
  "tidak-didukung": "browser tanpa lokasi",
  "kurang-akurat": "lokasi HP kurang akurat",
};
