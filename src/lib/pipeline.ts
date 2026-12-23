// Helper murni modul Pipeline + Laporan (fase cermin, baca-saja).
// Tanpa ketergantungan Supabase/server-only agar bisa dipakai di komponen klien, server, dan node:test.

import { matchesQuery, normalize } from "./search.ts";
import type {
  Laporan1bRow,
  PipelineCalcRow,
  PipelineIdle,
  PipelineStatus,
  PipelineTahapEfektif,
  SalesBucket,
} from "./types.ts";

export const PIPELINE_TABS = ["aktif", "perlu_fu", "diproses", "batal_lost", "direvisi", "semua"] as const;
export type PipelineTab = (typeof PIPELINE_TABS)[number];

export const PIPELINE_TAB_LABEL: Record<PipelineTab, string> = {
  aktif: "Aktif",
  perlu_fu: "Perlu FU",
  diproses: "Diproses",
  batal_lost: "Batal/Lost",
  direvisi: "Direvisi",
  semua: "Semua",
};

export const TAHAP_LABEL: Record<PipelineTahapEfektif, string> = {
  calon_klien: "Calon klien",
  penawaran_terkirim: "Penawaran terkirim",
  diproses: "Diproses",
  batal_lost: "Batal/Lost",
  batal_lost_auto: "Batal/Lost (>45h)",
  direvisi: "Direvisi",
};

export const STATUS_STYLE: Record<PipelineStatus, { badge: string; dot: string }> = {
  Aktif: { badge: "border-ongoing/30 bg-ongoing/10 text-ink", dot: "bg-ongoing" },
  Diproses: { badge: "border-done/30 bg-done/10 text-ink", dot: "bg-done" },
  "Batal/Lost": { badge: "border-red-300 bg-red-50 text-red-700", dot: "bg-red-600" },
  Direvisi: { badge: "border-line bg-bg text-muted", dot: "bg-muted" },
};

export const IDLE_STYLE: Record<
  PipelineIdle | "normal",
  { badge: string; dot: string; label: string }
> = {
  normal: { badge: "border-line bg-card text-ink", dot: "bg-done", label: "≤ 15 hari" },
  kuning: {
    badge: "border-pending/40 bg-pending/10 font-bold text-pending-ink",
    dot: "bg-pending",
    label: "16–30 hari",
  },
  merah: {
    badge: "border-red-300 bg-red-50 font-bold text-red-700",
    dot: "bg-red-600",
    label: "31–45 hari",
  },
  abu: {
    badge: "border-line bg-bg text-muted",
    dot: "bg-muted",
    label: "> 45 hari (auto)",
  },
};

export const SALES_BUCKETS: readonly SalesBucket[] = ["Raka", "Dimas", "Joint (ES)"] as const;
export const PICS = ["RY", "RES", "VAL", "VLES"] as const;
export type PipelinePic = (typeof PICS)[number];

export const FOLLOWUP_KIND_LABEL: Record<"fu" | "accurate_sync" | "catatan", string> = {
  fu: "Follow-up",
  accurate_sync: "Sync Accurate",
  catatan: "Catatan",
};

export const BULAN_PENDEK = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

export const BULAN_PANJANG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export function idleVisual(hariDiam: number | null, idle: PipelineIdle | null) {
  if (hariDiam === null || hariDiam === undefined) return null;
  if (idle === "kuning" || idle === "merah" || idle === "abu") return IDLE_STYLE[idle];
  return IDLE_STYLE.normal;
}

// ---------------------------------------------------------------------------
// Parser query string filter
// ---------------------------------------------------------------------------

const TAB_ALIASES: Record<string, PipelineTab> = {
  aktif: "aktif",
  perlu_fu: "perlu_fu",
  "perlu fu": "perlu_fu",
  "perlu-fu": "perlu_fu",
  diproses: "diproses",
  batal_lost: "batal_lost",
  "batal/lost": "batal_lost",
  batal: "batal_lost",
  direvisi: "direvisi",
  semua: "semua",
};

export function pipelineTabFilter(v: unknown): PipelineTab {
  if (typeof v !== "string") return "aktif";
  const key = v.trim().toLowerCase();
  return TAB_ALIASES[key] ?? "aktif";
}

export function salesBucketFilter(v: unknown): SalesBucket | "" {
  if (typeof v !== "string") return "";
  const clean = v.trim();
  return (SALES_BUCKETS as readonly string[]).includes(clean) ? (clean as SalesBucket) : "";
}

export function picFilter(v: unknown): PipelinePic | "" {
  if (typeof v !== "string") return "";
  const up = v.trim().toUpperCase();
  return (PICS as readonly string[]).includes(up) ? (up as PipelinePic) : "";
}

/** Terima `YYYY-MM` atau `YYYY` (untuk filter Quo Date). Nilai lain → `""`. */
export function bulanFilter(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim();
  if (/^\d{4}$/.test(s)) return s;
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (!m) return "";
  const mon = Number(m[2]);
  return mon >= 1 && mon <= 12 ? s : "";
}

export function tahunFilter(v: unknown, fallback: number): number {
  if (typeof v !== "string") return fallback;
  const n = Number.parseInt(v.trim(), 10);
  return Number.isFinite(n) && n >= 2000 && n <= 2100 ? n : fallback;
}

// ---------------------------------------------------------------------------
// Format Rupiah, angka, persen, tanggal, bulan
// ---------------------------------------------------------------------------

const RP_INT_FMT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const RP_DEC_FMT = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DATE_ID_FMT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const TS_WIB_FMT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

export function formatRp(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
  const rounded = Math.round(Number(n) * 100) / 100;
  const formatted = Number.isInteger(rounded) ? RP_INT_FMT.format(rounded) : RP_DEC_FMT.format(rounded);
  return `Rp ${formatted}`;
}

export function formatPersen(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
  return `${Math.round(Number(n))}%`;
}

export function formatTanggalId(isoDate: string | null | undefined): string {
  const s = isoDate?.trim();
  if (!s) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return s;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? s : DATE_ID_FMT.format(d);
}

export function formatTimestampWIB(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${TS_WIB_FMT.format(d).replace(/\./g, ":")} WIB`;
}

export function formatPeriode(yyyymm: number | null | undefined): string {
  if (!yyyymm || !Number.isFinite(yyyymm)) return "—";
  const year = Math.floor(yyyymm / 100);
  const month = yyyymm % 100;
  if (month < 1 || month > 12) return String(yyyymm);
  return `${BULAN_PENDEK[month - 1]} ${year}`;
}

export function currentYearJakarta(now = new Date()): number {
  const y = new Intl.DateTimeFormat("en-CA", { year: "numeric", timeZone: "Asia/Jakarta" }).format(now);
  return Number.parseInt(y, 10);
}

// ---------------------------------------------------------------------------
// Filter, urut, dan ringkasan halaman /pipeline
// ---------------------------------------------------------------------------

export function matchesPipelineTab(row: PipelineCalcRow, tab: PipelineTab): boolean {
  switch (tab) {
    case "aktif":
      return row.status === "Aktif";
    case "perlu_fu":
      return row.perlu_fu === true;
    case "diproses":
      return row.status === "Diproses";
    case "batal_lost":
      return row.status === "Batal/Lost";
    case "direvisi":
      return row.status === "Direvisi";
    case "semua":
      return true;
  }
}

export type PipelineFilterInput = {
  tab: PipelineTab;
  sales?: SalesBucket | "";
  pic?: PipelinePic | "";
  bulan?: string;
  q?: string;
};

export function filterPipelineRows(rows: PipelineCalcRow[], f: PipelineFilterInput): PipelineCalcRow[] {
  const query = (f.q ?? "").trim();
  const bulan = bulanFilter(f.bulan ?? "");
  const sales = f.sales ?? "";
  const pic = f.pic ?? "";

  return rows.filter((row) => {
    if (!matchesPipelineTab(row, f.tab)) return false;
    if (sales && row.sales !== sales) return false;
    if (pic && row.pic !== pic) return false;
    if (bulan && !(row.quo_date ?? "").startsWith(bulan)) return false;
    if (query) {
      const hay = normalize(
        [row.klien, row.project_name, row.quo_no, row.consultant_eff].filter(Boolean).join(" "),
      );
      if (!matchesQuery(hay, query)) return false;
    }
    return true;
  });
}

export function sortPipelineRows(rows: PipelineCalcRow[], tab: PipelineTab): PipelineCalcRow[] {
  const copy = [...rows];
  if (tab === "aktif" || tab === "perlu_fu") {
    copy.sort((a, b) => {
      const ha = a.hari_diam ?? -1;
      const hb = b.hari_diam ?? -1;
      if (hb !== ha) return hb - ha;
      const da = a.quo_date ?? a.tgl ?? "";
      const db = b.quo_date ?? b.tgl ?? "";
      if (db !== da) return db.localeCompare(da);
      return a.id.localeCompare(b.id);
    });
    return copy;
  }

  copy.sort((a, b) => {
    const da = a.quo_date ?? a.tgl ?? "";
    const db = b.quo_date ?? b.tgl ?? "";
    if (db !== da) return db.localeCompare(da);
    if (b.tgl !== a.tgl) return b.tgl.localeCompare(a.tgl);
    return a.id.localeCompare(b.id);
  });
  return copy;
}

export type PipelineSummary = {
  tabCounts: Record<PipelineTab, number>;
  terbukaJml: number;
  terbukaNilai: number;
  perluFuJml: number;
  diprosesTahunIniJml: number;
  diprosesTahunIniNilai: number;
};

export function summarizePipeline(rows: PipelineCalcRow[], year: number): PipelineSummary {
  const tabCounts: Record<PipelineTab, number> = {
    aktif: 0,
    perlu_fu: 0,
    diproses: 0,
    batal_lost: 0,
    direvisi: 0,
    semua: rows.length,
  };
  let terbukaJml = 0;
  let terbukaNilai = 0;
  let perluFuJml = 0;
  let diprosesTahunIniJml = 0;
  let diprosesTahunIniNilai = 0;

  for (const r of rows) {
    if (r.status === "Aktif") {
      tabCounts.aktif += 1;
      terbukaJml += 1;
      terbukaNilai += Number(r.quo_value ?? 0);
    } else if (r.status === "Diproses") {
      tabCounts.diproses += 1;
      if (r.periode_so !== null && Math.floor(r.periode_so / 100) === year) {
        diprosesTahunIniJml += 1;
        diprosesTahunIniNilai += Number(r.quo_value ?? 0);
      }
    } else if (r.status === "Batal/Lost") {
      tabCounts.batal_lost += 1;
    } else if (r.status === "Direvisi") {
      tabCounts.direvisi += 1;
    }

    if (r.perlu_fu) {
      tabCounts.perlu_fu += 1;
      perluFuJml += 1;
    }
  }

  return {
    tabCounts,
    terbukaJml,
    terbukaNilai,
    perluFuJml,
    diprosesTahunIniJml,
    diprosesTahunIniNilai,
  };
}

export function availableQuoYears(rows: PipelineCalcRow[], fallbackYear: number): number[] {
  const years = new Set<number>([fallbackYear]);
  for (const r of rows) {
    if (r.periode_quo) years.add(Math.floor(r.periode_quo / 100));
  }
  return [...years].sort((a, b) => b - a);
}

export function availableLaporanYears(rows: PipelineCalcRow[], fallbackYear: number): number[] {
  const years = new Set<number>([fallbackYear]);
  for (const r of rows) {
    if (r.periode_tgl) years.add(Math.floor(r.periode_tgl / 100));
    if (r.periode_quo) years.add(Math.floor(r.periode_quo / 100));
    if (r.periode_so) years.add(Math.floor(r.periode_so / 100));
  }
  return [...years].sort((a, b) => b - a);
}

// ---------------------------------------------------------------------------
// Agregat Laporan 1, 1b, 3, 3b
// ---------------------------------------------------------------------------

export type Laporan1MonthRow = {
  month: number;
  periode: number;
  calonKlien: number;
  penawaran: number;
  diproses: number;
  nilaiDiproses: number;
  target: number | null;
  pctTarget: number | null;
  pctKonversi: number | null;
};

export type Laporan1Result = {
  months: Laporan1MonthRow[];
  total: Omit<Laporan1MonthRow, "month" | "periode">;
};

/**
 * 1. Ringkasan per bulan:
 * - calon klien baru: jumlah baris pada bulan Tgl (`periode_tgl`)
 * - penawaran: jumlah baris ber-Quo No pada bulan Quo Date (`periode_quo`)
 * - Diproses (SO): jumlah & nilai baris `Diproses` pada bulan `periode_so` (`coalesce(so_date, quo_date)`)
 * - target & % target dari `sales_targets`
 * - konversi penawaran → SO = Diproses ÷ Penawaran (%)
 */
/**
 * Jumlah bulan target yang dihitung di baris Total tabel 1 (rumus sheet Laporan!G20):
 * tahun lalu = 12, tahun depan = 0, tahun berjalan = bulan sekarang (WIB). `today` = "YYYY-MM-DD".
 */
export function bulanTargetBerjalan(year: number, today: string): number {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  if (year < y) return 12;
  if (year > y) return 0;
  return m;
}

/**
 * Tabel 1 "Ringkasan per bulan" (rumus sheet Laporan!C8:J20): calon klien per bulan Tgl dan penawaran per bulan
 * Quo Date TIDAK menghitung baris Direvisi; Diproses per bulan Tgl SO (fallback Quo Date).
 */
export function computeLaporan1(
  rows: PipelineCalcRow[],
  year: number,
  monthlyTarget: number | null,
  today: string,
): Laporan1Result {
  const months: Laporan1MonthRow[] = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    return {
      month,
      periode: year * 100 + month,
      calonKlien: 0,
      penawaran: 0,
      diproses: 0,
      nilaiDiproses: 0,
      target: monthlyTarget,
      pctTarget: null,
      pctKonversi: null,
    };
  });

  const byPeriode = new Map(months.map((m) => [m.periode, m]));

  for (const r of rows) {
    const direvisi = r.status === "Direvisi";
    if (r.periode_tgl && !direvisi) {
      const m = byPeriode.get(r.periode_tgl);
      if (m) m.calonKlien += 1;
    }
    if (r.quo_no && r.periode_quo && !direvisi) {
      const m = byPeriode.get(r.periode_quo);
      if (m) m.penawaran += 1;
    }
    if (r.status === "Diproses" && r.periode_so) {
      const m = byPeriode.get(r.periode_so);
      if (m) {
        m.diproses += 1;
        m.nilaiDiproses += Number(r.quo_value ?? 0);
      }
    }
  }

  let totCalon = 0;
  let totPenawaran = 0;
  let totDiproses = 0;
  let totNilai = 0;

  for (const m of months) {
    m.pctTarget =
      m.target !== null && m.target > 0 ? Math.round((m.nilaiDiproses / m.target) * 100) : null;
    m.pctKonversi = m.penawaran > 0 ? Math.round((m.diproses / m.penawaran) * 100) : null;

    totCalon += m.calonKlien;
    totPenawaran += m.penawaran;
    totDiproses += m.diproses;
    totNilai += m.nilaiDiproses;
  }

  const totalTarget = monthlyTarget !== null ? monthlyTarget * bulanTargetBerjalan(year, today) : null;
  return {
    months,
    total: {
      calonKlien: totCalon,
      penawaran: totPenawaran,
      diproses: totDiproses,
      nilaiDiproses: totNilai,
      target: totalTarget,
      pctTarget: totalTarget !== null && totalTarget > 0 ? Math.round((totNilai / totalTarget) * 100) : null,
      pctKonversi: totPenawaran > 0 ? Math.round((totDiproses / totPenawaran) * 100) : null,
    },
  };
}

export type Laporan1bNormalized = {
  months: (Laporan1bRow & { month: number })[];
  total: Omit<Laporan1bRow, "periode">;
};

/** Lengkapi 12 bulan untuk hasil RPC `sales_laporan_1b` dan hitung baris Total. */
export function normalizeLaporan1b(rows: Laporan1bRow[], year: number): Laporan1bNormalized {
  const byPeriode = new Map(rows.map((r) => [r.periode, r]));
  const months: (Laporan1bRow & { month: number })[] = [];

  let penawaran = 0;
  let diproses = 0;
  let batal_lost = 0;
  let terbuka = 0;
  let nilai_batal_lost = 0;
  let nilai_terbuka = 0;

  for (let month = 1; month <= 12; month += 1) {
    const periode = year * 100 + month;
    const hit = byPeriode.get(periode);
    const row = hit
      ? {
          month,
          periode,
          penawaran: hit.penawaran,
          diproses: hit.diproses,
          batal_lost: hit.batal_lost,
          terbuka: hit.terbuka,
          pct_berhasil: hit.pct_berhasil,
          nilai_batal_lost: Number(hit.nilai_batal_lost ?? 0),
          nilai_terbuka: Number(hit.nilai_terbuka ?? 0),
        }
      : {
          month,
          periode,
          penawaran: 0,
          diproses: 0,
          batal_lost: 0,
          terbuka: 0,
          pct_berhasil: null,
          nilai_batal_lost: 0,
          nilai_terbuka: 0,
        };

    months.push(row);
    penawaran += row.penawaran;
    diproses += row.diproses;
    batal_lost += row.batal_lost;
    terbuka += row.terbuka;
    nilai_batal_lost += row.nilai_batal_lost;
    nilai_terbuka += row.nilai_terbuka;
  }

  const decided = diproses + batal_lost;
  return {
    months,
    total: {
      penawaran,
      diproses,
      batal_lost,
      terbuka,
      pct_berhasil: decided > 0 ? Math.round((diproses / decided) * 100) : null,
      nilai_batal_lost,
      nilai_terbuka,
    },
  };
}

export type SalesCell = { jml: number; nilai: number };

export type Laporan3MonthRow = {
  month: number;
  periode: number;
  bySales: Record<SalesBucket, SalesCell>;
  total: SalesCell;
};

export type Laporan3Result = {
  months: Laporan3MonthRow[];
  total: {
    bySales: Record<SalesBucket, SalesCell>;
    total: SalesCell;
  };
};

const emptySalesCells = (): Record<SalesBucket, SalesCell> => ({
  Raka: { jml: 0, nilai: 0 },
  Dimas: { jml: 0, nilai: 0 },
  "Joint (ES)": { jml: 0, nilai: 0 },
});

/**
 * 3. Per sales (Diproses) per bulan `periode_so`.
 * Memakai `row.sales` (`sales_pic.bucket`: Raka / Dimas / Joint (ES)); tidak pernah memetakan RES/VLES.
 */
export function computeLaporan3(rows: PipelineCalcRow[], year: number): Laporan3Result {
  const months: Laporan3MonthRow[] = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    return {
      month,
      periode: year * 100 + month,
      bySales: emptySalesCells(),
      total: { jml: 0, nilai: 0 },
    };
  });
  const byPeriode = new Map(months.map((m) => [m.periode, m]));

  for (const r of rows) {
    if (r.status !== "Diproses" || !r.periode_so) continue;
    const m = byPeriode.get(r.periode_so);
    if (!m) continue;
    const cell = m.bySales[r.sales];
    if (!cell) continue;
    const nilai = Number(r.quo_value ?? 0);
    cell.jml += 1;
    cell.nilai += nilai;
    m.total.jml += 1;
    m.total.nilai += nilai;
  }

  const totalBySales = emptySalesCells();
  const grandTotal: SalesCell = { jml: 0, nilai: 0 };

  for (const m of months) {
    for (const s of SALES_BUCKETS) {
      totalBySales[s].jml += m.bySales[s].jml;
      totalBySales[s].nilai += m.bySales[s].nilai;
    }
    grandTotal.jml += m.total.jml;
    grandTotal.nilai += m.total.nilai;
  }

  return {
    months,
    total: { bySales: totalBySales, total: grandTotal },
  };
}

export type Laporan3bSalesRow = {
  sales: SalesBucket | "Total";
  penawaran: number;
  diproses: number;
  batalLost: number;
  terbuka: number;
  pctBerhasil: number | null;
  nilaiBatalLost: number;
};

/**
 * 3b. Hasil penawaran per sales (tahun terpilih per Quo Date, revisi tidak dihitung dobel).
 * Kriteria baris identik dengan `sales_laporan_1b`: `quo_no IS NOT NULL`, `status !== 'Direvisi'`,
 * dan tahun `periode_quo` === `year`.
 */
export function computeLaporan3b(rows: PipelineCalcRow[], year: number): {
  rows: Laporan3bSalesRow[];
  total: Laporan3bSalesRow;
} {
  const map = new Map<SalesBucket, Laporan3bSalesRow>(
    SALES_BUCKETS.map((sales) => [
      sales,
      {
        sales,
        penawaran: 0,
        diproses: 0,
        batalLost: 0,
        terbuka: 0,
        pctBerhasil: null,
        nilaiBatalLost: 0,
      },
    ]),
  );

  for (const r of rows) {
    if (!r.quo_no || r.status === "Direvisi" || !r.periode_quo) continue;
    if (Math.floor(r.periode_quo / 100) !== year) continue;
    const entry = map.get(r.sales);
    if (!entry) continue;

    entry.penawaran += 1;
    if (r.status === "Diproses") {
      entry.diproses += 1;
    } else if (r.status === "Batal/Lost") {
      entry.batalLost += 1;
      entry.nilaiBatalLost += Number(r.quo_value ?? 0);
    } else if (r.status === "Aktif") {
      entry.terbuka += 1;
    }
  }

  const outRows = SALES_BUCKETS.map((s) => {
    const entry = map.get(s)!;
    const decided = entry.diproses + entry.batalLost;
    entry.pctBerhasil = decided > 0 ? Math.round((entry.diproses / decided) * 100) : null;
    return entry;
  });

  const totPenawaran = outRows.reduce((acc, r) => acc + r.penawaran, 0);
  const totDiproses = outRows.reduce((acc, r) => acc + r.diproses, 0);
  const totBatal = outRows.reduce((acc, r) => acc + r.batalLost, 0);
  const totTerbuka = outRows.reduce((acc, r) => acc + r.terbuka, 0);
  const totNilaiBatal = outRows.reduce((acc, r) => acc + r.nilaiBatalLost, 0);
  const totDecided = totDiproses + totBatal;

  return {
    rows: outRows,
    total: {
      sales: "Total",
      penawaran: totPenawaran,
      diproses: totDiproses,
      batalLost: totBatal,
      terbuka: totTerbuka,
      pctBerhasil: totDecided > 0 ? Math.round((totDiproses / totDecided) * 100) : null,
      nilaiBatalLost: totNilaiBatal,
    },
  };
}
