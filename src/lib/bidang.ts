/**
 * Teks aturan spare dan pembulatan luas bidang.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export const SPARE_ATURAN: string =
  "Lebar dan tinggi masing-masing +6–10 cm, dibulatkan ke kelipatan 5 cm (maks. +10). Luas m² dibulatkan ke atas 2 desimal.";

/**
 * Hasil perhitungan spare satu sisi (cm).
 * `v` adalah ukuran cm setelah spare, `flag` bernilai true bila spare < 6 cm.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export type SpareResult = { v: number; flag: boolean };

/**
 * Hitung ukuran spare (+6..10 cm ke kelipatan 5 cm, maks. +10 cm; bila lewat 10 cm, turun 5 cm dan tandai `flag`).
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export function spareCm(x: number): SpareResult {
  if (!(x > 0)) return { v: 0, flag: false };
  let c = Math.ceil((x + 6) / 5) * 5;
  let flag = false;
  if (c - x > 10) {
    c -= 5;
    flag = true;
  }
  return { v: c, flag };
}

/**
 * Bulatkan ke atas hingga 2 angka di belakang koma dengan kompensasi noise floating-point.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export function ceil2(v: number): number {
  return Math.ceil(Math.round(v * 1e6) / 1e4) / 100;
}

/**
 * Bulatkan ke terdekat hingga 2 angka di belakang koma.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Parse angka dari string/number (mendukung desimal koma seperti `"380,5"` -> `380.5`), mengembalikan `NaN` jika tidak valid.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export function parseNum(s: unknown): number {
  const v = parseFloat(String(s ?? "").replace(",", "."));
  return isFinite(v) ? v : NaN;
}

/**
 * Masukan ukuran satu bidang untuk Form Survey / Kalkulator Bidang.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export type BidangInput = {
  lebarCm: number | string;
  tinggiCm: number | string;
  sisi?: number | string;
};

/**
 * Hasil perhitungan spare dan luas m² untuk satu bidang.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export type BidangResult = {
  ok: boolean;
  spareLebarCm: number;
  spareTinggiCm: number;
  spareKurang: boolean;
  spareKurangLebar: boolean;
  spareKurangTinggi: boolean;
  m2PerSisi: number;
  sisi: number;
  m2Total: number;
};

/**
 * Hitung ukuran spare dan luas (per sisi serta total dengan pengali `sisi`, default 1) untuk satu bidang.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export function hitungBidang(b: BidangInput): BidangResult {
  const l = parseNum(b.lebarCm);
  const t = parseNum(b.tinggiCm);
  const sisi = Math.max(1, parseInt(String(b.sisi ?? "")) || 1);
  const L = spareCm(l);
  const T = spareCm(t);
  const m2 = L.v && T.v ? ceil2((L.v * T.v) / 10000) : 0;
  return {
    ok: !!m2,
    spareLebarCm: L.v,
    spareTinggiCm: T.v,
    spareKurang: L.flag || T.flag,
    spareKurangLebar: L.flag,
    spareKurangTinggi: T.flag,
    m2PerSisi: m2,
    sisi,
    m2Total: round2(m2 * sisi),
  };
}

/**
 * Hitung total luas m² dari daftar bidang Form Survey (penjumlahan `m2Total` lalu dibulatkan 2 desimal).
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export function totalM2(list: BidangInput[]): number {
  return round2(list.reduce((s, b) => s + hitungBidang(b).m2Total, 0));
}

/**
 * Masukan perhitungan penawaran harga pada Kalkulator Bidang.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export type QuoteInput = {
  bidang: BidangInput[];
  hargaPerM2: number;
  diskonPersen: number;
  instalasiPerM2: number | null;
  minCharge: number;
  ppn: boolean;
};

/**
 * Rincian luas dan nominal material per baris bidang pada penawaran.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export type QuoteLine = { m2: number; jumlah: number };

/**
 * Hasil lengkap perhitungan penawaran harga Kalkulator Bidang.
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export type QuoteResult = {
  lines: QuoteLine[];
  totalM2: number;
  material: number;
  instalasi: number;
  minChargeApplied: boolean;
  dpp: number;
  ppn: number;
  grandTotal: number;
};

/**
 * Hitung penawaran harga Kalkulator Bidang (material, instalasi + minCharge, DPP, PPN 11%, dan grand total).
 * Sumber: artifact Kalkulator Bidang + Form Survey, 17 Nov 2026.
 */
export function hitungQuote(q: QuoteInput): QuoteResult {
  let tot = 0;
  let sub = 0;
  const lines: QuoteLine[] = [];

  for (const b of q.bidang) {
    const m2 = hitungBidang(b).m2Total;
    tot = Math.round((tot + m2) * 100) / 100;
    const amt = m2 * q.hargaPerM2 * (1 - q.diskonPersen / 100);
    sub += amt;
    lines.push({ m2, jumlah: amt });
  }

  let instalasi = 0;
  let minChargeApplied = false;
  if (q.instalasiPerM2 !== null && tot > 0) {
    instalasi = tot * q.instalasiPerM2;
    if (instalasi < q.minCharge) {
      instalasi = q.minCharge;
      minChargeApplied = true;
    }
  }

  const dpp = sub + instalasi;
  const ppn = q.ppn ? Math.round(dpp * 0.11) : 0;
  const grandTotal = dpp + ppn;

  return {
    lines,
    totalM2: tot,
    material: sub,
    instalasi,
    minChargeApplied,
    dpp,
    ppn,
    grandTotal,
  };
}
