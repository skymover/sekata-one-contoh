import { z } from "zod";

export const KEPUTUSAN = { belum: "Belum ditentukan", dipinjam: "Dipinjam", diberikan: "Diberikan" } as const;
export type Keputusan = keyof typeof KEPUTUSAN;
export type Kiriman = {
  id: string; tanggal: string; barang: { nama: string; jumlah: number }[]; penerima: string; alamat: string; diminta_oleh: string; cara_kirim: string; no_resi: string;
  keputusan: Keputusan; rencana_kembali: string | null; kembali: string | null; catatan: string;
};
const tgl = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid.");
const teks = (n: number) => z.string().trim().max(n, `Terlalu panjang, maksimal ${n} huruf.`);
export const kirimanSchema = z.object({
  tanggal: tgl,
  barang: z.array(z.object({ nama: teks(150).min(1, "Isi nama barang."), jumlah: z.number().int().min(1, "Jumlah minimal 1.").max(9999) })).min(1, "Isi minimal satu barang.").max(30),
  penerima: teks(150).min(1, "Isi nama penerima."), alamat: teks(400), diminta_oleh: teks(80), cara_kirim: teks(80), no_resi: teks(80),
  keputusan: z.enum(["belum", "dipinjam", "diberikan"]), rencana_kembali: tgl.nullable(), kembali: tgl.nullable(), catatan: teks(1000),
})
  // Tanggal kembali hanya berarti untuk barang yang dipinjam.
  .transform((k) => (k.keputusan === "dipinjam" ? k : { ...k, rencana_kembali: null, kembali: null }))
  .refine((k) => !k.kembali || k.kembali >= k.tanggal, "Tanggal kembali lebih awal dari tanggal kirim.");
export type KirimanIsi = z.input<typeof kirimanSchema>;

/** Tanggal WIB saat dipanggil: halaman yang dibiarkan terbuka semalaman tidak memakai tanggal kemarin. */
export const hariIniWib = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
export type Saring = "semua" | "belum" | "dipinjam" | "telat" | "diberikan" | "kembali";
export const terlambat = (k: Pick<Kiriman, "keputusan" | "kembali" | "rencana_kembali">, hariIni: string) => k.keputusan === "dipinjam" && !k.kembali && Boolean(k.rencana_kembali) && k.rencana_kembali! < hariIni;
export function cocok(k: Kiriman, s: Saring, hariIni: string) {
  if (s === "belum") return k.keputusan === "belum";
  if (s === "dipinjam") return k.keputusan === "dipinjam" && !k.kembali;
  if (s === "telat") return terlambat(k, hariIni);
  if (s === "diberikan") return k.keputusan === "diberikan";
  if (s === "kembali") return Boolean(k.kembali);
  return true;
}
