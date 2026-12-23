// Modul Katalog material & test print: konstanta, helper tanggal, parse harga, slug, path foto, hash token.
// Fungsi murni (tanpa Supabase/zod/node:crypto) supaya aman dipakai di komponen klien, server action, dan node:test.

export const JENIS_MATERIAL = [
  "Vinyl print",
  "Spun Pearl",
  "Tekstil",
  "Ningrat",
  "Kain",
  "Sincol",
  "Sticker",
] as const;
export type JenisMaterial = (typeof JENIS_MATERIAL)[number];

export const CEK_FIELDS = ["jenis", "finish", "lebar", "cocok"] as const;
export type CekField = (typeof CEK_FIELDS)[number];
export const CEK_LABEL: Record<CekField, string> = {
  jenis: "Jenis",
  finish: "Finish",
  lebar: "Lebar",
  cocok: "Cocok untuk",
};

export const RIWAYAT_TIPE = ["Test print", "Mock up", "Cetak besar", "Indent"] as const;
export type RiwayatTipe = (typeof RIWAYAT_TIPE)[number];

export const RIWAYAT_HASIL = ["disetujui", "dipakai", "menunggu", "tidak_dipilih", "info"] as const;
export type RiwayatHasil = (typeof RIWAYAT_HASIL)[number];
export const RIWAYAT_HASIL_LABEL: Record<RiwayatHasil, string> = {
  disetujui: "Disetujui",
  dipakai: "Dipakai",
  menunggu: "Menunggu",
  tidak_dipilih: "Tidak dipilih",
  info: "Info",
};

export const SELL_PRICE_KINDS = ["material", "instalasi"] as const;
export type SellPriceKind = (typeof SELL_PRICE_KINDS)[number];
export const SELL_PRICE_KIND_LABEL: Record<SellPriceKind, string> = {
  material: "Material",
  instalasi: "Instalasi",
};

export const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
export const RESERVED_SLUGS = new Set(["baru", "harga", "link"]);
export const MAX_HARGA = 99_999_999_999_999.99;

export const isJenisMaterial = (v: unknown): v is JenisMaterial =>
  typeof v === "string" && (JENIS_MATERIAL as readonly string[]).includes(v);

export const isCekField = (v: unknown): v is CekField =>
  typeof v === "string" && (CEK_FIELDS as readonly string[]).includes(v);

export const isRiwayatTipe = (v: unknown): v is RiwayatTipe =>
  typeof v === "string" && (RIWAYAT_TIPE as readonly string[]).includes(v);

export const isRiwayatHasil = (v: unknown): v is RiwayatHasil =>
  typeof v === "string" && (RIWAYAT_HASIL as readonly string[]).includes(v);

export const isSellPriceKind = (v: unknown): v is SellPriceKind =>
  typeof v === "string" && (SELL_PRICE_KINDS as readonly string[]).includes(v);

/** Filter jenis dari query `?jenis=`; di luar 7 pilihan = semua (null). */
export const jenisFilter = (v: unknown): JenisMaterial | null => (isJenisMaterial(v) ? v : null);

// ---------------------------------------------------------------------------
// Slug & path foto
// ---------------------------------------------------------------------------

/** Saran slug dari kode material: huruf kecil, pemisah non-alfanumerik jadi `-`. */
export function suggestSlug(kode: string): string {
  return kode
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !RESERVED_SLUGS.has(slug);
}

/** Path storage foto material di bucket `photos`: katalog/<slug>/<photoId>.jpg + _thumb.jpg. */
export function katalogPhotoPaths(slug: string, photoId: string) {
  const base = `katalog/${slug}/${photoId}`;
  return { path: `${base}.jpg`, thumbPath: `${base}_thumb.jpg` };
}

/** Turunkan path thumbnail dari `foto_path`. */
export function katalogThumbPath(fotoPath: string | null | undefined): string | null {
  const clean = fotoPath?.trim();
  if (!clean) return null;
  if (/_thumb(\.[^./]+)?$/i.test(clean)) return clean;
  if (/\.[^./]+$/.test(clean)) return clean.replace(/(\.[^./]+)$/, "_thumb$1");
  return `${clean}_thumb.jpg`;
}

// ---------------------------------------------------------------------------
// Tanggal riwayat (presisi 'hari' | 'bulan')
// ---------------------------------------------------------------------------

export type TanggalPresisi = "hari" | "bulan";

export function parseTanggalRiwayat(
  input: string,
): { tanggal: string | null; tanggal_presisi: TanggalPresisi } | { error: string } {
  const raw = input.trim();
  if (raw === "") {
    return { tanggal: null, tanggal_presisi: "hari" };
  }

  const monthMatch = /^(\d{4})-(\d{2})$/.exec(raw);
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const month = Number(monthMatch[2]);
    if (month < 1 || month > 12 || year < 1900 || year > 2100) {
      return { error: "Bulan tidak valid (gunakan YYYY-MM)." };
    }
    return { tanggal: `${raw}-01`, tanggal_presisi: "bulan" };
  }

  const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dayMatch) {
    const year = Number(dayMatch[1]);
    const month = Number(dayMatch[2]);
    const day = Number(dayMatch[3]);
    if (year < 1900 || year > 2100) {
      return { error: "Tanggal tidak valid." };
    }
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
      return { error: "Tanggal tidak valid." };
    }
    return { tanggal: raw, tanggal_presisi: "hari" };
  }

  return { error: "Format tanggal harus YYYY-MM-DD atau YYYY-MM." };
}

const BULAN_FMT = new Intl.DateTimeFormat("id-ID", { month: "short", year: "numeric", timeZone: "UTC" });
const HARI_FMT = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const WAKTU_FMT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

/** Format tanggal riwayat: `bulan` → "Jul 2026", `hari` → "18 Nov 2026". */
export function formatTanggalRiwayat(
  tanggal: string | null | undefined,
  presisi: TanggalPresisi = "hari",
): string {
  const raw = tanggal?.trim();
  if (!raw) return "—";

  if (/^\d{4}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}-01T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? raw : BULAN_FMT.format(d);
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return raw;
    return presisi === "bulan" ? BULAN_FMT.format(d) : HARI_FMT.format(d);
  }

  return raw;
}

/** Konversi tanggal DB ke isi input form (`YYYY-MM` kalau presisi bulan). */
export function toTanggalInput(tanggal: string | null | undefined, presisi: TanggalPresisi): string {
  const raw = tanggal?.trim() ?? "";
  if (!raw) return "";
  return presisi === "bulan" ? raw.slice(0, 7) : raw;
}

/** Format timestamp ISO untuk tanggal tampilan WIB ("18 Nov 2026"). */
export function formatTanggalWIB(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : WAKTU_FMT.format(d);
}

// ---------------------------------------------------------------------------
// Parse & format harga
// ---------------------------------------------------------------------------

const UNIT_ALIASES: Record<string, string> = {
  m2: "m2",
  "m²": "m2",
  "m^2": "m2",
  sqm: "m2",
  panel: "panel",
  pnl: "panel",
  roll: "roll",
  rol: "roll",
  lembar: "lembar",
  lbr: "lembar",
  meter: "meter",
  mtr: "meter",
  m: "meter",
};

function normalizeSatuan(raw: string | undefined): string | null {
  if (!raw) return null;
  const low = raw.toLowerCase().trim();
  return UNIT_ALIASES[low] ?? low;
}

function parseIndonesianNumber(numStr: string): number | null {
  if (!/^\d[\d.,]*$/.test(numStr)) return null;

  let normalized: string;
  const hasDot = numStr.includes(".");
  const hasComma = numStr.includes(",");

  if (hasDot && hasComma) {
    // Format Indonesia: 1.250.500,50 (titik ribuan, koma desimal)
    if (!/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(numStr)) return null;
    normalized = numStr.replace(/\./g, "").replace(",", ".");
  } else if (hasDot) {
    if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) {
      normalized = numStr.replace(/\./g, "");
    } else if (/^\d+\.\d{1,2}$/.test(numStr)) {
      normalized = numStr;
    } else {
      return null;
    }
  } else if (hasComma) {
    if (/^\d{1,3}(,\d{3})+$/.test(numStr)) {
      normalized = numStr.replace(/,/g, "");
    } else if (/^\d+,\d{1,2}$/.test(numStr)) {
      normalized = numStr.replace(",", ".");
    } else {
      return null;
    }
  } else {
    normalized = numStr;
  }

  const val = Number(normalized);
  if (!Number.isFinite(val) || val < 0 || val > MAX_HARGA) return null;
  return Math.round(val * 100) / 100;
}

/**
 * Parse teks harga modal supplier (`"Rp 2.300.000/m²"` → `{ nilai: 2300000, satuan: "m2" }`).
 * Gagal parse / bukan Rupiah / rentang harga → `{ nilai: null, satuan: null }`.
 */
export function parseNilaiTeks(teks: string): { nilai: number | null; satuan: string | null } {
  const clean = teks.trim();
  if (!clean) return { nilai: null, satuan: null };

  const match = /^(?:rp\.?\s*|idr\s+)?(\d[\d.,]*)(?:\s*(?:\/|\bper\s+)\s*([a-zA-Z²2^]+))?$/i.exec(clean);
  if (!match) return { nilai: null, satuan: null };

  const nilai = parseIndonesianNumber(match[1]);
  if (nilai === null) return { nilai: null, satuan: null };

  const satuan = normalizeSatuan(match[2]);
  return { nilai, satuan };
}

const RP_INT_FMT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const RP_DEC_FMT = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PCT_FMT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** Format nominal Rp (`895000` → `"Rp 895.000"`). */
export function formatRupiah(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
  const val = Number(n);
  const rounded = Math.round(val * 100) / 100;
  const formatted = Number.isInteger(rounded) ? RP_INT_FMT.format(rounded) : RP_DEC_FMT.format(rounded);
  return `Rp ${formatted}`;
}

export function formatDiskon(n: number | null | undefined): string {
  const val = Number(n ?? 0);
  return `${PCT_FMT.format(val)}%`;
}

// ---------------------------------------------------------------------------
// Token link klien (SHA-256 hex)
// ---------------------------------------------------------------------------

/** Validasi bentuk token sebelum memanggil RPC `katalog_publik`. */
export function isValidKatalogToken(token: unknown): token is string {
  return typeof token === "string" && token.length >= 32 && token.length <= 256 && /^[A-Za-z0-9_-]+$/.test(token);
}

/** Hash token ke SHA-256 lowercase hex (sama dengan `encode(sha256(convert_to(p_token, 'UTF8')), 'hex')` di DB). */
export async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------
// Bentuk form & konversi baris DB
// ---------------------------------------------------------------------------

export type MaterialForm = {
  slug: string;
  kode: string;
  nama: string;
  jenis: string;
  finish: string;
  lebar: string;
  cocok: string;
  catatan: string;
  catatanInternal: string;
  itemAccurate: string;
  cek: CekField[];
  urut: string;
  aktif: boolean;
  fotoPath: string | null;
};

export function emptyMaterialForm(): MaterialForm {
  return {
    slug: "",
    kode: "",
    nama: "",
    jenis: "",
    finish: "",
    lebar: "",
    cocok: "",
    catatan: "",
    catatanInternal: "",
    itemAccurate: "",
    cek: [],
    urut: "0",
    aktif: true,
    fotoPath: null,
  };
}

export type MaterialWriteRow = {
  kode: string;
  nama: string;
  jenis: JenisMaterial | null;
  finish: string | null;
  lebar: string | null;
  cocok: string | null;
  catatan: string | null;
  catatan_internal: string | null;
  item_accurate: string | null;
  cek: CekField[];
  urut: number;
  aktif: boolean;
  foto_path: string | null;
};

const optText = (s: string | null | undefined): string | null => {
  const v = String(s ?? "").trim();
  return v === "" ? null : v;
};

export function toMaterialRow(f: MaterialForm): MaterialWriteRow {
  const urutNum = Number.parseInt(f.urut.trim() || "0", 10);
  return {
    kode: f.kode.trim(),
    nama: f.nama.trim(),
    jenis: isJenisMaterial(f.jenis) ? f.jenis : null,
    finish: optText(f.finish),
    lebar: optText(f.lebar),
    cocok: optText(f.cocok),
    catatan: optText(f.catatan),
    catatan_internal: optText(f.catatanInternal),
    item_accurate: optText(f.itemAccurate),
    cek: CEK_FIELDS.filter((c) => f.cek.includes(c)),
    urut: Number.isFinite(urutNum) ? urutNum : 0,
    aktif: Boolean(f.aktif),
    foto_path: f.fotoPath ? f.fotoPath.trim() || null : null,
  };
}

export function toMaterialForm(m: MaterialWriteRow & { slug: string }): MaterialForm {
  return {
    slug: m.slug,
    kode: m.kode,
    nama: m.nama ?? "",
    jenis: m.jenis ?? "",
    finish: m.finish ?? "",
    lebar: m.lebar ?? "",
    cocok: m.cocok ?? "",
    catatan: m.catatan ?? "",
    catatanInternal: m.catatan_internal ?? "",
    itemAccurate: m.item_accurate ?? "",
    cek: (m.cek ?? []).filter(isCekField),
    urut: String(m.urut ?? 0),
    aktif: Boolean(m.aktif),
    fotoPath: m.foto_path ?? null,
  };
}

export type RiwayatForm = {
  tipe: RiwayatTipe;
  tanggal: string;
  roNo: string;
  proyek: string;
  varian: string;
  ukuran: string;
  hasil: RiwayatHasil;
  catatan: string;
  perluCek: boolean;
};

export function emptyRiwayatForm(): RiwayatForm {
  return {
    tipe: "Test print",
    tanggal: "",
    roNo: "",
    proyek: "",
    varian: "",
    ukuran: "",
    hasil: "menunggu",
    catatan: "",
    perluCek: false,
  };
}

export type RiwayatWriteRow = {
  tipe: RiwayatTipe;
  tanggal: string | null;
  tanggal_presisi: TanggalPresisi;
  ro_no: string | null;
  proyek: string | null;
  varian: string | null;
  ukuran: string | null;
  hasil: RiwayatHasil;
  catatan: string | null;
  perlu_cek: boolean;
};

/**
 * Konversi form riwayat ke baris DB.
 * Sengaja TIDAK mengirim `project_id`, `created_by`, maupun `legacy_id` (diisi/dikunci trigger DB).
 */
export function toRiwayatRow(
  f: RiwayatForm,
  parsedDate: { tanggal: string | null; tanggal_presisi: TanggalPresisi },
): RiwayatWriteRow {
  const ro = optText(f.roNo);
  return {
    tipe: f.tipe,
    tanggal: parsedDate.tanggal,
    tanggal_presisi: parsedDate.tanggal_presisi,
    ro_no: ro ? ro.toUpperCase() : null,
    proyek: optText(f.proyek),
    varian: optText(f.varian),
    ukuran: optText(f.ukuran),
    hasil: f.hasil,
    catatan: optText(f.catatan),
    perlu_cek: Boolean(f.perluCek),
  };
}

export function toRiwayatForm(r: {
  tipe: RiwayatTipe;
  tanggal: string | null;
  tanggal_presisi: TanggalPresisi;
  ro_no: string | null;
  proyek: string | null;
  varian: string | null;
  ukuran: string | null;
  hasil: RiwayatHasil;
  catatan: string | null;
  perlu_cek: boolean;
}): RiwayatForm {
  return {
    tipe: isRiwayatTipe(r.tipe) ? r.tipe : "Test print",
    tanggal: toTanggalInput(r.tanggal, r.tanggal_presisi),
    roNo: r.ro_no ?? "",
    proyek: r.proyek ?? "",
    varian: r.varian ?? "",
    ukuran: r.ukuran ?? "",
    hasil: isRiwayatHasil(r.hasil) ? r.hasil : "menunggu",
    catatan: r.catatan ?? "",
    perluCek: Boolean(r.perlu_cek),
  };
}

export type MaterialPriceForm = {
  label: string;
  nilaiTeks: string;
  sumber: string;
  urut: string;
};

export const emptyMaterialPriceForm = (urut = 0): MaterialPriceForm => ({
  label: "",
  nilaiTeks: "",
  sumber: "",
  urut: String(urut),
});

export type SellPriceForm = {
  kind: SellPriceKind;
  materialId: string;
  label: string;
  harga: string;
  satuan: string;
  diskonPersen: string;
  minCharge: string;
  catatan: string;
  aktif: boolean;
  urut: string;
};

export const emptySellPriceForm = (kind: SellPriceKind = "material"): SellPriceForm => ({
  kind,
  materialId: "",
  label: "",
  harga: "",
  satuan: "m2",
  diskonPersen: "0",
  minCharge: "",
  catatan: "",
  aktif: true,
  urut: "0",
});
