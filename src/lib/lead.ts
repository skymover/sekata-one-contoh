// Data calon klien (lead) hasil tempel chat WA, plus format baris untuk tab "Pipeline" sheet
// "Reporting 2026 v2". Daftar & urutan kolom harus sama dengan v2/build.py (pcols, LISTS).
// Dipakai di server (AI) dan di browser (form + salin baris), jadi jangan import modul server di sini.

/** Batas panjang chat yang boleh ditempel. */
export const MAX_CHAT = 20_000;

export const AI_OFF_MESSAGE = "AI belum diaktifkan (isi GEMINI_API_KEY)";

/** 10 kategori Interest (Lists!E, normalize.py INTERESTS). Dropdown sheet menolak nilai lain. */
export const INTERESTS = [
  "Custom Design",
  "Sincol",
  "General Wallpaper",
  "Natural Wallpaper",
  "Klinkt",
  "Panel",
  "Sticker",
  "Installation",
  "Artwork & Finishing",
  "Lainnya",
] as const;
export type Interest = (typeof INTERESTS)[number];

/** Daftar Source di sheet (Lists!D). Chat WhatsApp = "WA". */
export const SOURCES = ["WA", "Principle", "Referral", "Walk-Ins", "IG", "Exhibition"] as const;
export type Source = (typeof SOURCES)[number];
export const SOURCE_LABEL: Record<Source, string> = {
  WA: "WA (WhatsApp)",
  Principle: "Principle",
  Referral: "Referral",
  "Walk-Ins": "Walk-Ins",
  IG: "IG (Instagram)",
  Exhibition: "Exhibition (pameran)",
};

/** Kode PIC yang diterima sheet (Lists!B). */
export const PICS = ["RY", "RES", "VAL", "VLES"] as const;
export type Pic = (typeof PICS)[number];

export const CALON_KLIEN = ["ya", "tidak", "ragu"] as const;
export type CalonKlien = (typeof CALON_KLIEN)[number];

export type LeadDraft = {
  calonKlien: CalonKlien;
  alasan: string;
  /** "Bpk X" / "Ibu X" / nama PT. */
  klien: string;
  noHp: string;
  /** Perusahaan / consultant yang dibawa klien → kolom Consultant. */
  perusahaan: string;
  namaProject: string;
  lokasi: string;
  /** Kosong = belum dipilih (isi manual). */
  interest: Interest | "";
  interestRagu: boolean;
  /** Kebutuhan + ukuran, teks bebas. */
  kebutuhan: string;
  source: Source;
  catatan: string;
  /** YYYY-MM-DD */
  tgl: string;
  /** YYYY-MM-DD atau kosong. */
  lastFu: string;
  /** Asal Tgl, buat keterangan di form. */
  tglDari: "chat" | "ai" | "hari_ini" | "manual";
};

export function emptyLead(today: string): LeadDraft {
  return {
    calonKlien: "ya",
    alasan: "",
    klien: "",
    noHp: "",
    perusahaan: "",
    namaProject: "",
    lokasi: "",
    interest: "",
    interestRagu: false,
    kebutuhan: "",
    source: "WA",
    catatan: "",
    tgl: today,
    lastFu: "",
    tglDari: "hari_ini",
  };
}

// Sementara sebelum ada tabel sales_pic: PIC dari nama depan akun. Sales lain dikosongkan
// (diisi sendiri di sheet).
const PIC_BY_FIRST_NAME: Record<string, Pic> = { raka: "RY" };

export function picForName(fullName: string): Pic | "" {
  const first = fullName.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return PIC_BY_FIRST_NAME[first] ?? "";
}

/** Tanggal hari ini di WIB (server Vercel jalan di UTC). */
export function todayJakarta(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
}

export function isIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** Satu baris: tab/enter jadi spasi (tab memecah kolom, enter memecah baris di sheet). */
export function oneLine(s: string): string {
  return s.replace(/[\t\r\n\u2028\u2029]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

/** Sapaan seperti normalize.py: Pak/Bapak/Bp/Bpk. → "Bpk", Bu → "Ibu" (cek sheet menolak "Bpk."). */
export function honorific(name: string): string {
  return oneLine(name)
    .replace(/^(?:bpk|bapak|pak|bp)(?:\.\s*|\s+)/i, "Bpk ")
    .replace(/^(?:ibu|bu)(?:\.\s*|\s+)/i, "Ibu ");
}

/** Nomor HP Indonesia ke format 08xx; nomor lain dibiarkan (dibersihkan). */
export function normalizePhone(raw: string): string {
  const s = oneLine(raw);
  if (!s) return "";
  const plus = s.startsWith("+");
  const digits = s.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return s;
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  return plus ? `+${digits}` : digits;
}

const INTEREST_ALIASES: Record<string, Interest> = {
  // normalize.py INTEREST_MAP + sebutan umum
  "sincol & custom design": "Custom Design",
  "natural wallpaper & csd": "Custom Design",
  csd: "Custom Design",
  custom: "Custom Design",
  mural: "Custom Design",
  sekata: "Lainnya",
  "jing shang": "Natural Wallpaper",
  greenland: "Natural Wallpaper",
  "urban textile": "General Wallpaper",
  semesta: "General Wallpaper",
  wallpaper: "General Wallpaper",
  artwork: "Artwork & Finishing",
  painting: "Artwork & Finishing",
  "rock paint": "Artwork & Finishing",
  emboss: "Artwork & Finishing",
  "3d printing": "Artwork & Finishing",
  stiker: "Sticker",
  install: "Installation",
  "install only": "Installation",
};

/** Cocokkan teks bebas ke salah satu Interest (huruf besar/kecil bebas). null = tidak cocok. */
export function matchInterest(raw: string): Interest | null {
  const key = oneLine(raw).toLowerCase();
  if (!key) return null;
  return INTERESTS.find((i) => i.toLowerCase() === key) ?? INTEREST_ALIASES[key] ?? null;
}

export function matchSource(raw: string): Source | null {
  const key = oneLine(raw).toLowerCase().replace(/[^a-z]/g, "");
  if (!key) return null;
  if (key === "whatsapp" || key === "wa") return "WA";
  if (key === "instagram") return "IG";
  return SOURCES.find((s) => s.toLowerCase().replace(/[^a-z]/g, "") === key) ?? null;
}

/** Kolom Pipeline A..Q (build.py pcols). R–T rumus, U ke kanan tidak diisi. */
export const PIPELINE_COLUMNS = [
  "Tahap",
  "Tgl",
  "PIC",
  "Klien",
  "Source",
  "Interest",
  "Nama Project",
  "Last FU",
  "Catatan",
  "Quo No",
  "Quo Date",
  "Quo Value",
  "Client Status",
  "Client Type",
  "Consultant",
  "Project Type",
  "Termin",
] as const;

/** Kebutuhan, lokasi, dan No HP tidak punya kolom sendiri di Pipeline, jadi ikut Catatan. */
export function sheetCatatan(lead: LeadDraft): string {
  const part = (label: string, value: string) => {
    const v = oneLine(value).replace(/[\s.;,]+$/, "");
    return v && `${label}${v}`;
  };
  return [
    part("", lead.catatan),
    part("Kebutuhan: ", lead.kebutuhan),
    part("Lokasi: ", lead.lokasi),
    part("HP: ", lead.noHp),
  ]
    .filter(Boolean)
    .join("; ");
}

/**
 * Isi sel yang aman di-paste ke Google Sheets: satu baris, dan teks yang diawali = + - @
 * diberi petik (') supaya tidak dibaca sebagai rumus (isi chat bisa saja berisi "=IMPORTXML(...)").
 */
export function sheetCell(value: string): string {
  const v = oneLine(value);
  return /^[=+\-@]/.test(v) ? `'${v}` : v;
}

const sheetDate = (s: string) => (isIsoDate(s) ? s : "");

/** Satu baris Pipeline (A..Q) sesuai urutan kolom sheet v2. */
export function pipelineRow(lead: LeadDraft, pic: Pic | ""): string[] {
  return [
    "Calon klien", // A Tahap
    sheetDate(lead.tgl), // B Tgl
    pic, // C PIC
    sheetCell(honorific(lead.klien)), // D Klien
    lead.source, // E Source
    lead.interest, // F Interest
    sheetCell(lead.namaProject), // G Nama Project
    sheetDate(lead.lastFu), // H Last FU
    sheetCell(sheetCatatan(lead)), // I Catatan
    "", // J Quo No
    "", // K Quo Date
    "", // L Quo Value
    "", // M Client Status (kosong = otomatis)
    "", // N Client Type (kosong = ikut tab Klien)
    sheetCell(lead.perusahaan), // O Consultant
    "", // P Project Type
    "", // Q Termin
  ];
}

export function toTsv(cells: string[]): string {
  return cells.join("\t");
}

/** Yang perlu dicek sebelum di-paste (mirip kolom Cek di sheet). */
export function leadWarnings(lead: LeadDraft, pic: Pic | ""): string[] {
  const w: string[] = [];
  if (lead.calonKlien === "tidak") w.push("AI menilai ini bukan calon klien.");
  if (lead.calonKlien === "ragu") w.push("AI ragu ini calon klien atau bukan.");
  if (!lead.klien.trim()) w.push("Nama klien masih kosong (wajib di sheet).");
  if (!lead.interest) w.push("Interest belum dipilih (wajib di sheet).");
  else if (lead.interestRagu) w.push("Interest tebakan AI, cek lagi.");
  if (!pic) w.push("PIC kosong, isi di sheet (RY / RES / VAL / VLES).");
  if (!isIsoDate(lead.tgl)) w.push("Tgl belum diisi.");
  if (lead.lastFu && isIsoDate(lead.tgl) && lead.lastFu < lead.tgl) w.push("Last FU sebelum Tgl.");
  return w;
}
