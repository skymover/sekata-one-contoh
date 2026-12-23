// Hitungan dokumen Accurate (tanpa server, supaya bisa diuji). Qty selalu 2 desimal dibulatkan ke atas, total mengikuti cara Accurate.
import { z } from "zod";

export const SERI = ["KMP-RY", "KMP-ES", "KMP-VL", "SKT-RY", "SKT-ES", "SKT-VL"] as const;
export const SALES = {
  "Raka Contoh": { nomor: "E.99004", hp: "081200000001" },
  "Hendra Wijaya": { nomor: "E.99003", hp: "081200000002" },
  "M.Dimas": { nomor: "E.99013", hp: "+62 812 0000 0003" },
} as const;
type NamaSales = keyof typeof SALES;
export const salesBawaan = (seri: string): NamaSales => (seri.endsWith("RY") ? "Raka Contoh" : seri.endsWith("VL") ? "M.Dimas" : "Hendra Wijaya");

const teks = (n: number) => z.string().trim().max(n);
const angka = z.coerce.number().finite();
const panel = z.object({ width_cm: angka.positive().max(10_000), height_cm: angka.positive().max(10_000), count: angka.int().positive().max(1000).default(1) });
const jumlah = {
  item_no: teks(40).min(1), unit: teks(20).optional(), notes: teks(500).optional(), original_line: z.coerce.number().int().positive().optional(),
  qty: angka.positive().max(100_000).optional(), panels: z.array(panel).max(60).optional(), sum_of_lines: z.array(z.coerce.number().int().positive()).max(60).optional(),
};
const tanggal = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
export const usulanQuo = z.object({
  revise: teks(40).optional(), series: z.enum(SERI).optional(), customer_no: teks(40).optional(), date: tanggal, description: teks(200).optional(),
  consultant: teks(100).optional(), project_type: teks(100).optional(), location: teks(100).optional(),
  lead_time: teks(100).optional(), installation: teks(100).optional(), payment_terms: teks(100).optional(),
  salesperson: z.enum(Object.keys(SALES) as [NamaSales, ...NamaSales[]]).optional(),
  lines: z.array(z.object({ ...jumlah, area: teks(100).optional(), price: angka.nonnegative().max(999_000_000), discount_percent: angka.min(0).max(100).optional(), discount_rp: angka.nonnegative().optional() })).min(1).max(60),
});
export const usulanRo = z.object({
  revise: teks(40).optional(), series: z.enum(SERI).optional(), date: tanggal, title: teks(150).min(1), quotation_number: teks(40).optional(), jo_number: teks(60).optional(), as_draft: z.boolean({ error: "is required: true = Accurate draft, false = real RO" }),
  lines: z.array(z.object(jumlah)).min(1).max(60),
});
export const usulanHapus = z.object({ kind: z.enum(["quo", "so", "ro"]), number: teks(40).min(1) });
export const usulanSo = z.object({ quotation_number: teks(40).min(1), date: tanggal, po_number: teks(60).optional() });

export type Barang = { nama: string; satuan: string[] };
type BarisUsul = z.infer<z.ZodObject<typeof jumlah>>;
export type Baris = { asal: number; area: string; item_no: string; item: string; notes: string; qty: number; unit: string; price: number; discount_percent: number; discount_rp: number; total: number };

/** Formulir QUO Accurate tidak mencetak catatan barang sama sekali kalau lebih dari 3 baris (baris panjang yang terlipat ikut dihitung, kira-kira 42 huruf). */
export const barisCetak = (catatan: string) => catatan.split("\n").reduce((n, b) => n + Math.max(1, Math.ceil(b.trim().length / 42)), 0);

/** Ke atas 2 desimal; toFixed membuang ekor biner (3,14 yang tersimpan 3,1400000000000001 tidak boleh jadi 3,15). */
export const naik2 = (x: number) => Math.ceil(Number((x * 100).toFixed(6))) / 100;

/** Qty per baris. Ukuran panel hanya untuk satuan m²; test print m² (100016) memakai pembulatan biasa, bukan ke atas (aturan user 30 Okt). */
export function hitungQty(l: BarisUsul[], barang: Map<string, Barang>) {
  const out: { item: string; unit: string; qty: number }[] = [];
  l.forEach((b, i) => {
    const salah = (t: string) => new Error(`Line ${i + 1}: ${t}`);
    if ([b.qty !== undefined, Boolean(b.panels?.length), Boolean(b.sum_of_lines?.length)].filter(Boolean).length !== 1) throw salah("give exactly one of qty, panels, or sum_of_lines.");
    const x = barang.get(b.item_no);
    if (!x) throw salah(`item ${b.item_no} does not exist in Accurate.`);
    const unit = b.unit ? x.satuan.find((s) => s.toLowerCase() === b.unit!.toLowerCase().replace("m2", "m²")) : x.satuan[0];
    if (!unit) throw salah(`${b.item_no} is sold per ${x.satuan.join(" or ")}, not ${b.unit}.`);
    if (b.panels?.length && unit !== "m²") throw salah(`${b.item_no} is sold per ${unit}, so give qty instead of panels.`);
    const mentah = b.qty ?? (b.panels?.length ? b.panels.reduce((s, p) => s + (p.width_cm * p.height_cm * p.count) / 10_000, 0) : b.sum_of_lines!.reduce((s, n) => {
      if (n > i) throw salah("sum_of_lines may only point to earlier lines.");
      return s + out[n - 1].qty;
    }, 0));
    out.push({ item: x.nama, unit, qty: b.item_no === "100016" ? Math.max(0.01, Math.round(Number((mentah * 100).toFixed(6))) / 100) : naik2(mentah) });
  });
  return out;
}
export function hitungBaris(l: z.infer<typeof usulanQuo>["lines"], barang: Map<string, Barang>): Baris[] {
  return hitungQty(l, barang).map(({ item, unit, qty }, i) => {
    const b = l[i], kotor = qty * b.price, persen = b.discount_percent ?? 0, rp = persen ? 0 : (b.discount_rp ?? 0);
    if (rp > kotor) throw new Error(`Line ${i + 1}: the discount is larger than the amount.`);
    return { asal: b.original_line ?? 0, area: b.area ?? "", item_no: b.item_no, item, notes: b.notes ?? "", qty, unit, price: b.price, discount_percent: persen, discount_rp: rp, total: Math.round((kotor * (1 - persen / 100) - rp) * 100) / 100 };
  });
}
export function jumlahkan(b: Baris[]) {
  const subtotal = Math.round(b.reduce((s, x) => s + x.total, 0)), ppn = Math.round(subtotal * 0.11);
  return { subtotal, ppn, total: subtotal + ppn };
}
/** Nomor sesudah yang terbesar di tahun itu; hitungan seri mulai lagi dari 001 tiap tahun. */
export function nomorSesudah(jenis: "QUO" | "RO", seri: string, iso: string, ada: string[]) {
  const pola = new RegExp(`^${jenis}/${seri}/${iso.slice(2, 4)}\\d\\d-(\\d{3,})$`);
  const besar = ada.reduce((m, n) => Math.max(m, Number(pola.exec(n)?.[1] ?? 0)), 0);
  return `${jenis}/${seri}/${iso.slice(2, 4)}${iso.slice(5, 7)}-${String(besar + 1).padStart(3, "0")}`;
}
/** id baris lama yang tidak dipakai lagi di revisi; baris yang sama tidak boleh dipakai dua kali. */
export function pasangkan(asal: number[], idLama: number[]) {
  const pakai = asal.map((n) => { if (!n) return 0; if (!idLama[n - 1]) throw new Error(`original_line ${n} does not exist in the document.`); return idLama[n - 1]; });
  const isi = pakai.filter(Boolean);
  if (new Set(isi).size !== isi.length) throw new Error("The same original_line is used twice.");
  return { pakai, hapus: idLama.filter((id) => !isi.includes(id)) };
}
