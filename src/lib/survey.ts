// Modul Survey lapangan: konstanta, konversi form ↔ baris DB, rencana sinkron bidang, dan hak akses per survey.
// Fungsi murni (tanpa Supabase/zod) supaya bisa dipakai form di HP, server action, dan node:test.
// Nilai spare/m²/total di DB dihitung trigger; di sini hanya pratinjau (hitungBidang) dan baris yang dikirim.

import { hitungBidang, parseNum, round2 } from "./bidang.ts";
import { canReviewSurvey, canWriteSurvey, type Access } from "./roles.ts";

export const SURVEY_STATUSES = ["baru", "dibaca", "quo"] as const;
export type SurveyStatus = (typeof SURVEY_STATUSES)[number];
export const SURVEY_STATUS_LABEL: Record<SurveyStatus, string> = {
  baru: "Baru",
  dibaca: "Dibaca",
  quo: "Sudah QUO",
};

/** Pilihan akses lift persis seperti CHECK di DB. "Belum dicek" = null. */
export const AKSES_LIFT = ["Ada lift barang", "Lift penumpang saja", "Tidak ada lift (tangga)", "Lantai dasar"] as const;
export type AksesLift = (typeof AKSES_LIFT)[number];

/** Kondisi bidang persis seperti CHECK di DB (urutan ini juga urutan simpan). */
export const KONDISI = ["Plester halus", "Perlu dempul", "Ada wallpaper lama", "Lembab", "Lainnya"] as const;
export type Kondisi = (typeof KONDISI)[number];

export const MAX_BIDANG = 100;
/** Batas numeric(8,2) di DB. */
export const MAX_UKURAN_CM = 999_999.99;
/** Geser sementara `urut` saat urutan bidang berubah (unique (survey_id, urut), tiap request = transaksi sendiri). */
export const URUT_GESER = 1000;

export const isSurveyStatus = (v: unknown): v is SurveyStatus =>
  typeof v === "string" && (SURVEY_STATUSES as readonly string[]).includes(v);
export const isAksesLift = (v: unknown): v is AksesLift =>
  typeof v === "string" && (AKSES_LIFT as readonly string[]).includes(v);
export const isKondisi = (v: unknown): v is Kondisi =>
  typeof v === "string" && (KONDISI as readonly string[]).includes(v);

// ---------------------------------------------------------------------------
// Form (state di klien, semua teks supaya input bisa kosong / pakai koma)
// ---------------------------------------------------------------------------

export type BidangForm = {
  /** null = bidang baru (belum tersimpan, belum bisa diberi foto). */
  id: string | null;
  nama: string;
  lebar: string;
  tinggi: string;
  sisi: string;
  kondisi: Kondisi[];
  kondisiLain: string;
  tinggiLebih3m: boolean;
  catatan: string;
};

export type SurveyForm = {
  tanggal: string;
  spvNama: string;
  proyek: string;
  consultant: string;
  lokasi: string;
  aksesLantai: string;
  /** "" = Belum dicek. */
  aksesLift: string;
  jamKerja: string;
  catatanUmum: string;
  bidang: BidangForm[];
};

export const emptyBidang = (): BidangForm => ({
  id: null,
  nama: "",
  lebar: "",
  tinggi: "",
  sisi: "1",
  kondisi: [],
  kondisiLain: "",
  tinggiLebih3m: false,
  catatan: "",
});

export function emptySurvey(tanggal: string, spvNama: string): SurveyForm {
  return {
    tanggal,
    spvNama,
    proyek: "",
    consultant: "",
    lokasi: "",
    aksesLantai: "",
    aksesLift: "",
    jamKerja: "",
    catatanUmum: "",
    bidang: [emptyBidang()],
  };
}

// ---------------------------------------------------------------------------
// Baris DB (kolom yang BOLEH dikirim; kolom hitungan diisi trigger)
// ---------------------------------------------------------------------------

export type SurveyRow = {
  tanggal: string;
  spv_nama: string;
  proyek: string;
  consultant: string | null;
  lokasi: string | null;
  akses_lantai: string | null;
  akses_lift: AksesLift | null;
  akses_jam_kerja: string | null;
  catatan_umum: string | null;
};

export type BidangRow = {
  nama: string;
  lebar_cm: number;
  tinggi_cm: number;
  sisi: number;
  kondisi: Kondisi[];
  kondisi_lain: string | null;
  tinggi_lebih_3m: boolean;
  catatan: string | null;
};

/** Bidang tersimpan, seperti dibaca dari DB (numeric datang sebagai number). */
export type BidangDb = BidangRow & {
  id: string;
  urut: number;
  spare_lebar_cm: number;
  spare_tinggi_cm: number;
  spare_kurang: boolean;
  m2_per_sisi: number;
  m2_total: number;
};

export type SurveyDb = SurveyRow & {
  id: string;
  project_id: string | null;
  status: SurveyStatus;
  quo_no: string | null;
  spv_id: string | null;
  jumlah_bidang: number;
  total_m2: number;
  is_contoh: boolean;
  read_at: string | null;
  read_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

const teks = (s: string | null | undefined) => {
  const v = String(s ?? "").trim();
  return v === "" ? null : v;
};

/** Ukuran lapangan (cm) dari input: koma boleh, kosong/tidak valid/negatif = 0, 2 desimal. */
export function ukuranCm(s: string | number | null | undefined): number {
  const v = parseNum(s);
  if (!(v > 0)) return 0;
  return Math.min(round2(v), MAX_UKURAN_CM);
}

/** Jumlah sisi 1–99 (kosong/tidak valid = 1). */
export function sisiInt(s: string | number | null | undefined): number {
  const v = parseInt(String(s ?? ""), 10);
  if (!Number.isFinite(v) || v < 1) return 1;
  return Math.min(v, 99);
}

/** Input ukuran tidak valid (bukan angka, negatif, atau terlalu besar). Kosong = valid (dianggap 0). */
export function ukuranInvalid(s: string): boolean {
  if (s.trim() === "") return false;
  const v = parseNum(s);
  return Number.isNaN(v) || v < 0 || v > MAX_UKURAN_CM;
}

/** Batas tinggi bidang untuk tanda "Tinggi > 3 m" (cm). */
export const TINGGI_3M_CM = 300;

/**
 * Tanda "Tinggi > 3 m" setelah input tinggi berubah: ikut otomatis hanya saat tinggi melewati 300 cm
 * (naik → dicentang, turun → dilepas). Di luar itu pilihan manual user dipertahankan.
 */
export function tinggi3mSetelahUbah(prevTinggi: string, nextTinggi: string, current: boolean): boolean {
  const before = ukuranCm(prevTinggi) > TINGGI_3M_CM;
  const after = ukuranCm(nextTinggi) > TINGGI_3M_CM;
  return before === after ? current : after;
}

export function toSurveyRow(f: SurveyForm): SurveyRow {
  return {
    tanggal: f.tanggal,
    spv_nama: f.spvNama.trim(),
    proyek: f.proyek.trim(),
    consultant: teks(f.consultant),
    lokasi: teks(f.lokasi),
    akses_lantai: teks(f.aksesLantai),
    akses_lift: isAksesLift(f.aksesLift) ? f.aksesLift : null,
    akses_jam_kerja: teks(f.jamKerja),
    catatan_umum: teks(f.catatanUmum),
  };
}

/** Bidang form → baris DB. `urut` 1-based dipakai untuk nama default kalau nama kosong. */
export function toBidangRow(b: BidangForm, urut: number): BidangRow {
  const kondisi = KONDISI.filter((k) => b.kondisi.includes(k));
  return {
    nama: b.nama.trim() || `Bidang ${urut}`,
    lebar_cm: ukuranCm(b.lebar),
    tinggi_cm: ukuranCm(b.tinggi),
    sisi: sisiInt(b.sisi),
    kondisi,
    kondisi_lain: kondisi.includes("Lainnya") ? teks(b.kondisiLain) : null,
    tinggi_lebih_3m: Boolean(b.tinggiLebih3m),
    catatan: teks(b.catatan),
  };
}

const angkaForm = (n: number | null | undefined) => (n && n > 0 ? String(Number(n)) : "");

/** Survey + bidang tersimpan → state form edit. */
export function toSurveyForm(s: SurveyRow, bidang: (BidangRow & { id: string })[]): SurveyForm {
  return {
    tanggal: s.tanggal,
    spvNama: s.spv_nama ?? "",
    proyek: s.proyek ?? "",
    consultant: s.consultant ?? "",
    lokasi: s.lokasi ?? "",
    aksesLantai: s.akses_lantai ?? "",
    aksesLift: isAksesLift(s.akses_lift) ? s.akses_lift : "",
    jamKerja: s.akses_jam_kerja ?? "",
    catatanUmum: s.catatan_umum ?? "",
    bidang: bidang.map((b) => ({
      id: b.id,
      nama: b.nama ?? "",
      lebar: angkaForm(b.lebar_cm),
      tinggi: angkaForm(b.tinggi_cm),
      sisi: String(b.sisi ?? 1),
      kondisi: (b.kondisi ?? []).filter(isKondisi),
      kondisiLain: b.kondisi_lain ?? "",
      tinggiLebih3m: Boolean(b.tinggi_lebih_3m),
      catatan: b.catatan ?? "",
    })),
  };
}

// ---------------------------------------------------------------------------
// Pratinjau (nilai di DB tetap dari trigger)
// ---------------------------------------------------------------------------

export function pratinjauBidang(b: Pick<BidangForm, "lebar" | "tinggi" | "sisi">) {
  return hitungBidang({ lebarCm: ukuranCm(b.lebar), tinggiCm: ukuranCm(b.tinggi), sisi: sisiInt(b.sisi) });
}

/** Total m² pratinjau: jumlah m² total per bidang, 2 desimal (sama dengan rollup trigger). */
export function pratinjauTotal(list: Pick<BidangForm, "lebar" | "tinggi" | "sisi">[]): number {
  return round2(list.reduce((s, b) => s + pratinjauBidang(b).m2Total, 0));
}

// ---------------------------------------------------------------------------
// Sinkron bidang (jangan hapus-lalu-isi: foto terikat ke bidang.id)
// ---------------------------------------------------------------------------

export type BidangDesired = BidangRow & { id: string | null };
export type BidangExisting = BidangRow & { id: string; urut: number };

export type BidangSyncPlan = {
  /** Bidang yang dibuang dari form (foto ikut terhapus lewat cascade; file storage dihapus terpisah). */
  remove: string[];
  /** Tahap 1: geser urut bidang lama yang pindah posisi ke urut + URUT_GESER supaya tidak bentrok. */
  bump: { id: string; urut: number }[];
  /** Tahap 2: bidang lama yang berubah (isi dan/atau urut final). */
  update: { id: string; row: BidangRow & { urut: number } }[];
  /** Tahap 3: bidang baru (id dibuat di server supaya urutannya bisa dikembalikan ke form). */
  insert: (BidangRow & { id: string; urut: number })[];
  /** id final per posisi form (untuk mengaktifkan tombol foto di form). */
  ids: string[];
};

const sameRow = (a: BidangRow, b: BidangRow) =>
  a.nama === b.nama &&
  Number(a.lebar_cm) === Number(b.lebar_cm) &&
  Number(a.tinggi_cm) === Number(b.tinggi_cm) &&
  Number(a.sisi) === Number(b.sisi) &&
  KONDISI.filter((k) => a.kondisi.includes(k)).join("|") === KONDISI.filter((k) => b.kondisi.includes(k)).join("|") &&
  (a.kondisi_lain ?? null) === (b.kondisi_lain ?? null) &&
  Boolean(a.tinggi_lebih_3m) === Boolean(b.tinggi_lebih_3m) &&
  (a.catatan ?? null) === (b.catatan ?? null);

/**
 * Rencana sinkron bidang: buang yang hilang, ubah yang ada, tambah yang baru; urut final = posisi di form (1..n).
 * Kalau ada bidang lama yang pindah urut, semua bidang lama yang pindah digeser dulu (+1000) supaya
 * unique (survey_id, urut) tidak bentrok di tengah jalan. id yang bukan milik survey ini ditolak.
 */
export function planBidangSync(
  existing: BidangExisting[],
  desired: BidangDesired[],
  newId: () => string,
): BidangSyncPlan | { error: string } {
  const byId = new Map(existing.map((b) => [b.id, b]));
  const seen = new Set<string>();
  for (const d of desired) {
    if (d.id === null) continue;
    if (!byId.has(d.id)) return { error: "Ada bidang yang sudah tidak ada di survey ini. Muat ulang halaman lalu coba lagi." };
    if (seen.has(d.id)) return { error: "Bidang ganda di form. Muat ulang halaman lalu coba lagi." };
    seen.add(d.id);
  }

  const plan: BidangSyncPlan = {
    remove: existing.filter((b) => !seen.has(b.id)).map((b) => b.id),
    bump: [],
    update: [],
    insert: [],
    ids: [],
  };
  desired.forEach((d, i) => {
    const urut = i + 1;
    const { id, ...row } = d;
    if (id === null) {
      const nid = newId();
      plan.insert.push({ ...row, id: nid, urut });
      plan.ids.push(nid);
      return;
    }
    const old = byId.get(id)!;
    if (old.urut !== urut) plan.bump.push({ id, urut: urut + URUT_GESER });
    if (old.urut !== urut || !sameRow(old, row)) plan.update.push({ id, row: { ...row, urut } });
    plan.ids.push(id);
  });
  return plan;
}

// ---------------------------------------------------------------------------
// Hak akses per survey (cermin RLS survey_can_edit + policy delete; DB tetap penjaganya)
// ---------------------------------------------------------------------------

export type SurveyAccess = { edit: boolean; remove: boolean; review: boolean };

export function surveyAccess(
  u: Access & { id: string },
  s: Pick<SurveyDb, "status" | "created_by" | "spv_id">,
): SurveyAccess {
  const review = canReviewSurvey(u);
  const owner = canWriteSurvey(u) && (s.created_by === u.id || s.spv_id === u.id);
  return {
    review,
    edit: review || (owner && s.status !== "quo"),
    remove: review || (owner && s.status === "baru"),
  };
}

// ---------------------------------------------------------------------------
// Tampilan
// ---------------------------------------------------------------------------

const M2_FMT = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CM_FMT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const TANGGAL_FMT = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** 12.39 → "12,39". */
export const formatM2 = (n: number | null | undefined) => M2_FMT.format(Number(n ?? 0));
/** 412.5 → "412,5". */
export const formatCm = (n: number | null | undefined) => CM_FMT.format(Number(n ?? 0));

/** "2026-11-18" → "18 Nov 2026". */
export function formatTanggal(tanggal: string): string {
  const d = new Date(`${tanggal}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? tanggal : TANGGAL_FMT.format(d);
}

/** Tanggal hari ini di WIB (YYYY-MM-DD), sama dengan default kolom `tanggal` di DB. */
export function todayWIB(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
}

/** Status dari query `?status=`; selain tiga status = semua. */
export const statusFilter = (v: unknown): SurveyStatus | null => (isSurveyStatus(v) ? v : null);

/** Path storage foto survey: surveys/<survey_id>/<photo_id>.jpg + _thumb.jpg. */
export function surveyPhotoPaths(surveyId: string, photoId: string) {
  const base = `surveys/${surveyId}/${photoId}`;
  return { path: `${base}.jpg`, thumbPath: `${base}_thumb.jpg` };
}
