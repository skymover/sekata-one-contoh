// Validasi input modul Katalog di server action (zod). Dipisah dari katalog.ts agar zod tidak ikut ke bundle form.

import { z } from "zod";
import {
  CEK_FIELDS,
  JENIS_MATERIAL,
  MAX_HARGA,
  RESERVED_SLUGS,
  RIWAYAT_HASIL,
  RIWAYAT_TIPE,
  SELL_PRICE_KINDS,
  SLUG_RE,
  parseTanggalRiwayat,
  type MaterialForm,
  type MaterialPriceForm,
  type RiwayatForm,
  type SellPriceForm,
} from "./katalog.ts";

const teks = (max: number, label: string) =>
  z.string().max(max, `${label} terlalu panjang (maks. ${max} huruf).`);

export const materialSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, "Slug wajib diisi.")
    .max(80, "Slug terlalu panjang (maks. 80 huruf).")
    .regex(SLUG_RE, "Slug hanya boleh huruf kecil, angka, dan tanda hubung (-), diawali huruf/angka.")
    .refine((s) => !RESERVED_SLUGS.has(s), "Slug tersebut dipakai halaman sistem. Pilih slug lain."),
  kode: z
    .string()
    .trim()
    .min(1, "Kode material wajib diisi.")
    .max(80, "Kode material terlalu panjang (maks. 80 huruf)."),
  nama: teks(200, "Nama material"),
  jenis: z
    .string()
    .refine((v) => v === "" || (JENIS_MATERIAL as readonly string[]).includes(v), "Jenis material tidak valid."),
  finish: teks(200, "Finish"),
  lebar: teks(200, "Lebar"),
  cocok: teks(400, "Cocok untuk"),
  catatan: teks(4000, "Catatan"),
  catatanInternal: teks(4000, "Catatan internal"),
  itemAccurate: teks(200, "Item Accurate"),
  cek: z.array(z.enum(CEK_FIELDS)).max(CEK_FIELDS.length),
  urut: z
    .string()
    .trim()
    .refine((s) => s === "" || /^-?\d{1,6}$/.test(s), "Urut harus berupa bilangan bulat."),
  aktif: z.boolean(),
  fotoPath: z
    .string()
    .max(300)
    .refine((p) => p.startsWith("katalog/"), "Path foto tidak valid.")
    .nullable(),
}) satisfies z.ZodType<MaterialForm>;

export function parseMaterialForm(input: unknown): { data: MaterialForm } | { error: string } {
  const r = materialSchema.safeParse(input);
  if (r.success) return { data: r.data };
  return { error: r.error.issues[0].message };
}

export const riwayatSchema = z.object({
  tipe: z.enum(RIWAYAT_TIPE, { error: "Tipe riwayat tidak valid." }),
  tanggal: z.string().max(20, "Format tanggal tidak valid."),
  roNo: teks(100, "No. RO"),
  proyek: teks(200, "Nama proyek"),
  varian: teks(200, "Varian"),
  ukuran: teks(200, "Ukuran"),
  hasil: z.enum(RIWAYAT_HASIL, { error: "Hasil tidak valid." }),
  catatan: teks(2000, "Catatan riwayat"),
  perluCek: z.boolean(),
}) satisfies z.ZodType<RiwayatForm>;

export function parseRiwayatForm(
  input: unknown,
): { data: RiwayatForm; parsedDate: { tanggal: string | null; tanggal_presisi: "hari" | "bulan" } } | { error: string } {
  const r = riwayatSchema.safeParse(input);
  if (!r.success) return { error: r.error.issues[0].message };
  const parsedDate = parseTanggalRiwayat(r.data.tanggal);
  if ("error" in parsedDate) return { error: parsedDate.error };
  return { data: r.data, parsedDate };
}

export const materialPriceSchema = z.object({
  label: z.string().trim().min(1, "Label harga wajib diisi.").max(120, "Label terlalu panjang (maks. 120 huruf)."),
  nilaiTeks: z
    .string()
    .trim()
    .min(1, "Nilai harga wajib diisi.")
    .max(120, "Nilai harga terlalu panjang (maks. 120 huruf)."),
  sumber: teks(200, "Sumber"),
  urut: z
    .string()
    .trim()
    .refine((s) => s === "" || /^-?\d{1,5}$/.test(s), "Urut harus berupa bilangan bulat."),
}) satisfies z.ZodType<MaterialPriceForm>;

export function parseMaterialPriceForm(input: unknown): { data: MaterialPriceForm } | { error: string } {
  const r = materialPriceSchema.safeParse(input);
  if (r.success) return { data: r.data };
  return { error: r.error.issues[0].message };
}

function parseNumericText(s: string): number | null {
  const clean = s.trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

export const sellPriceSchema = z.object({
  kind: z.enum(SELL_PRICE_KINDS, { error: "Kelompok harga tidak valid." }),
  materialId: z
    .string()
    .trim()
    .refine((v) => v === "" || z.uuid().safeParse(v).success, "Material tertaut tidak valid."),
  label: z.string().trim().min(1, "Label wajib diisi.").max(120, "Label terlalu panjang (maks. 120 huruf)."),
  harga: z.string().trim().min(1, "Harga wajib diisi.").max(30),
  satuan: z.string().trim().min(1, "Satuan wajib diisi.").max(30, "Satuan terlalu panjang (maks. 30 huruf)."),
  diskonPersen: z.string().trim().max(10),
  minCharge: z.string().trim().max(30),
  catatan: teks(500, "Catatan"),
  aktif: z.boolean(),
  urut: z
    .string()
    .trim()
    .refine((s) => s === "" || /^-?\d{1,5}$/.test(s), "Urut harus berupa bilangan bulat."),
}) satisfies z.ZodType<SellPriceForm>;

export type ParsedSellPrice = {
  kind: "material" | "instalasi";
  material_id: string | null;
  label: string;
  harga: number;
  satuan: string;
  diskon_persen: number;
  min_charge: number | null;
  catatan: string | null;
  aktif: boolean;
  urut: number;
};

export function parseSellPriceForm(input: unknown): { data: ParsedSellPrice } | { error: string } {
  const r = sellPriceSchema.safeParse(input);
  if (!r.success) return { error: r.error.issues[0].message };

  const f = r.data;
  const harga = parseNumericText(f.harga);
  if (harga === null || harga < 0 || harga > MAX_HARGA) {
    return { error: "Harga harus berupa angka ≥ 0 (maks. 2 desimal)." };
  }

  const diskonStr = f.diskonPersen === "" ? "0" : f.diskonPersen;
  const diskon = parseNumericText(diskonStr);
  if (diskon === null || diskon < 0 || diskon > 100) {
    return { error: "Diskon harus antara 0 sampai 100%." };
  }

  let minCharge: number | null = null;
  if (f.kind === "instalasi" && f.minCharge !== "") {
    const mc = parseNumericText(f.minCharge);
    if (mc === null || mc < 0 || mc > MAX_HARGA) {
      return { error: "Minimum charge harus berupa angka ≥ 0 (maks. 2 desimal)." };
    }
    minCharge = mc;
  }

  const urut = Number.parseInt(f.urut || "0", 10);
  const cat = f.catatan.trim();
  return {
    data: {
      kind: f.kind,
      material_id: f.materialId || null,
      label: f.label,
      harga,
      satuan: f.satuan,
      diskon_persen: diskon,
      min_charge: minCharge,
      catatan: cat === "" ? null : cat,
      aktif: f.aktif,
      urut: Number.isFinite(urut) ? urut : 0,
    },
  };
}

export const katalogLinkSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Label link wajib diisi.")
    .max(120, "Label terlalu panjang (maks. 120 huruf)."),
  expiresAt: z
    .string()
    .trim()
    .refine(
      (s) => s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isNaN(Date.parse(s)),
      "Tanggal kedaluwarsa tidak valid.",
    ),
});
