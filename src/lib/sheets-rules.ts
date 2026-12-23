// Apa saja yang boleh dibaca/ditulis halaman Analisis. Datanya di tabel analisis_sheet, strukturnya sama dengan Google Sheets.
export const DATA = "SHEET_DATA";
export const CRM = "SHEET_CRM";
export const V2 = "SHEET_DAFTAR";

const RANGE = /^[A-Za-z]+![A-Z]{1,2}\d{1,5}(:[A-Z]{1,2}\d{1,5})?$/;
const BACA: Record<string, RegExp> = {
  [DATA]: /^(Data|Jawaban|TagUnusual|Target|Kontrol)!/,
  [CRM]: /^(CRM|MasterData)!/,
  [V2]: /^Lists!/,
};
const KOLOM_CRM: Record<string, string> = {
  C: "Closed", I: "Client Status", J: "Client Type", K: "Consultant", M: "Source", O: "Project Type", V: "Termin", X: "Last Follow Up",
};
// [sheet, range, jumlah baris, jumlah kolom]
const TULIS: [string, RegExp, number, number][] = [
  [CRM, /^CRM!([CIJKMOVX])([3-9]|[1-9]\d{1,3})$/, 1, 1],
  [V2, /^Lists!K([2-9]|[1-9]\d{1,2})$/, 1, 1],
  [DATA, /^Jawaban!A([2-9]|[1-9]\d{1,3}):G\1$/, 1, 7],
  [DATA, /^TagUnusual!A([2-9]|[1-9]\d{1,3}):F\1$/, 1, 6],
  [DATA, /^Kontrol!B1:B3$/, 3, 1],
];

export type Sel = string | number | boolean;

export const bolehBaca = (sheet: string, range: string) => RANGE.test(range) && !!BACA[sheet]?.test(range);

export function bolehTulis(sheet: string, range: string, values: unknown): values is Sel[][] {
  const t = TULIS.find(([s, r]) => s === sheet && r.test(range));
  return (
    !!t && Array.isArray(values) && values.length === t[2] &&
    values.every((row) => Array.isArray(row) && row.length === t[3] &&
      row.every((c) => typeof c === "boolean" || (typeof c === "number" && Number.isFinite(c)) || (typeof c === "string" && c.length <= 1000)))
  );
}

/** Satu kalimat pendek untuk log. `ref` = No. QUO di baris CRM itu (dibaca halaman tepat sebelum menulis). */
export function catatanTulis(range: string, values: Sel[][], ref: string): string {
  const v = values[0].map((x) => String(x).slice(0, 60));
  if (range.startsWith("CRM!")) return `${ref || range}: ${KOLOM_CRM[range[4]]} = ${range[4] === "X" ? "hari ini" : v[0]}`;
  if (range.startsWith("Lists!")) return `Consultant baru: ${v[0]}`;
  if (range.startsWith("Jawaban!")) return `Jawaban ${v[3]}: ${v[4]}`;
  if (range.startsWith("TagUnusual!")) return `Tag ${v[3]}: ${v[2] || "dihapus"}`;
  return "Minta data terbaru";
}

const kolom = (huruf: string) => [...huruf].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

/** "CRM!A2:Y1000" -> tab + kotak (baris dan kolom mulai dari 1). Panggil sesudah bolehBaca/bolehTulis. */
export function kotak(range: string) {
  const m = /^([A-Za-z]+)!([A-Z]{1,2})(\d+)(?::([A-Z]{1,2})(\d+))?$/.exec(range)!;
  const k1 = kolom(m[2]), r1 = Number(m[3]);
  return { tab: m[1], r1, k1, r2: m[5] ? Number(m[5]) : r1, k2: m[4] ? kolom(m[4]) : k1 };
}

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Teks seperti yang tampil di sheet: centang jadi TRUE/FALSE, nomor tanggal di kolom Last Follow Up jadi "22 Des 26". */
export function tampil(range: string, values: Sel[][]): string[][] {
  return values.map((row) => row.map((v) => {
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "number" && range.startsWith("CRM!X")) {
      const d = new Date(Date.UTC(1899, 11, 30) + v * 86_400_000);
      return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
    }
    return String(v);
  }));
}
