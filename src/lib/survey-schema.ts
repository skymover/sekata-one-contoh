// Validasi input form survey di server action (zod). Dipisah dari survey.ts supaya zod tidak ikut ke bundle form.

import { z } from "zod";
import { KONDISI, MAX_BIDANG, ukuranInvalid, type SurveyForm } from "./survey.ts";

const teks = (max: number, label: string) => z.string().max(max, `${label} terlalu panjang (maks. ${max} huruf).`);

const ukuran = (label: string) =>
  z
    .string()
    .max(20, `${label} tidak valid.`)
    .refine((s) => !ukuranInvalid(s), `${label} harus angka cm (boleh desimal), tidak negatif.`);

export const bidangSchema = z.object({
  id: z.uuid("Bidang tidak valid. Muat ulang halaman lalu coba lagi.").nullable(),
  nama: teks(100, "Nama bidang"),
  lebar: ukuran("Lebar"),
  tinggi: ukuran("Tinggi"),
  sisi: z
    .string()
    .max(3)
    .refine((s) => s.trim() === "" || /^\d{1,2}$/.test(s.trim()), "Sisi harus 1–99.")
    .refine((s) => s.trim() === "" || Number(s) >= 1, "Sisi harus 1–99."),
  kondisi: z.array(z.enum(KONDISI)).max(KONDISI.length),
  kondisiLain: teks(300, "Kondisi lain"),
  tinggiLebih3m: z.boolean(),
  catatan: teks(2000, "Catatan bidang"),
});

export const surveySchema = z.object({
  tanggal: z.iso.date("Tanggal tidak valid."),
  spvNama: teks(100, "Nama SPV"),
  proyek: z.string().trim().min(1, "Nama proyek wajib diisi.").max(200, "Nama proyek terlalu panjang (maks. 200 huruf)."),
  consultant: teks(200, "Consultant"),
  lokasi: teks(300, "Lokasi"),
  aksesLantai: teks(200, "Akses lantai"),
  aksesLift: z.string().max(50),
  jamKerja: teks(200, "Jam kerja"),
  catatanUmum: teks(4000, "Catatan umum"),
  bidang: z.array(bidangSchema).max(MAX_BIDANG, `Maksimal ${MAX_BIDANG} bidang per survey.`),
}) satisfies z.ZodType<SurveyForm>;

/** Validasi form; gagal → pesan Indonesia pertama (dengan nomor bidang kalau ada). */
export function parseSurveyForm(input: unknown): { data: SurveyForm } | { error: string } {
  const r = surveySchema.safeParse(input);
  if (r.success) return { data: r.data };
  const issue = r.error.issues[0];
  const [first, idx] = issue.path;
  const prefix = first === "bidang" && typeof idx === "number" ? `Bidang ${idx + 1}: ` : "";
  return { error: `${prefix}${issue.message}` };
}
