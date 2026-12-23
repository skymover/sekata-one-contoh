// Perkiraan biaya Ask AI kalau pindah dari paket Aria. Harga USD per 1 juta token, dicek langsung di sumbernya 23 Des 2026:
// https://api-docs.deepseek.com/quick_start/pricing dan https://openrouter.ai/api/v1/models (harga OpenRouter sering berubah).
export const HARGA_PER = "23 Des 2026";
export const KURS = 18_424; // IDR per USD, 23 Des 2026
type Tarif = { masuk: number; cache: number; keluar: number };
export const PENYEDIA: { nama: string; sibuk: Tarif; sepi: Tarif }[] = [
  { nama: "DeepSeek resmi", sibuk: { masuk: 0.3, cache: 0.006, keluar: 1.2 }, sepi: { masuk: 0.15, cache: 0.003, keluar: 0.6 } },
  { nama: "OpenRouter", sibuk: { masuk: 0.019, cache: 0.0006, keluar: 0.13 }, sepi: { masuk: 0.019, cache: 0.0006, keluar: 0.13 } },
];

export type Pakai = { sibuk: boolean; masuk: number; cache: number; keluar: number };
/** `masuk` sudah termasuk `cache`. Hasil dalam rupiah. */
export function biaya(p: (typeof PENYEDIA)[number], baris: Pakai[]) {
  return baris.reduce((n, b) => {
    const t = b.sibuk ? p.sibuk : p.sepi;
    return n + ((b.masuk - b.cache) * t.masuk + b.cache * t.cache + b.keluar * t.keluar) / 1e6;
  }, 0) * KURS;
}

/** Perkiraan satu bulan penuh dari pemakaian sejauh ini; null kalau datanya belum 7 hari (belum bisa dipercaya). */
export function sebulan(nilai: number, awal: string, akhir: number) {
  const hari = (akhir - Date.parse(awal)) / 86_400_000;
  return hari < 7 ? null : (nilai / hari) * 30;
}
