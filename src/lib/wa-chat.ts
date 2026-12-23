// Baca tanggal & pengirim dari teks chat WhatsApp yang ditempel, tanpa AI.
// Format yang dikenali (tanggal hari/bulan/tahun atau bulan/hari/tahun, jam pakai titik atau titik dua):
//   [29/10/26 10.12] Nama: pesan          (salin pesan di HP / ekspor iPhone)
//   29/10/26 10:12 - Nama: pesan          (ekspor Android)
//   [10.12, 29/10/2026] Nama: pesan       (salin dari WhatsApp Web/Desktop)
import { isIsoDate } from "./lead";

// Tanda arah teks & karakter tak terlihat yang sering ikut di ekspor WA.
const INVISIBLE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

const DATE = String.raw`(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})`;
const TIME = String.raw`\d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s?[AaPp]\.?\s?[Mm]\.?)?`;
const SENDER = String.raw`([^:\]]{1,60}?):`;
const PATTERNS = [
  new RegExp(String.raw`^\[${DATE},?\s+${TIME}\]\s*${SENDER}`),
  new RegExp(String.raw`^${DATE},?\s+${TIME}\s+[-–]\s+${SENDER}`),
  new RegExp(String.raw`^\[${TIME},\s*${DATE}\]\s*${SENDER}`),
];

export type WaChatInfo = {
  /** Tanggal pesan paling awal & paling akhir (YYYY-MM-DD), null kalau chat tanpa tanggal. */
  firstDate: string | null;
  lastDate: string | null;
  /** Nama pengirim unik, urut kemunculan. */
  senders: string[];
};

export function cleanChat(text: string): string {
  return text.replace(INVISIBLE, "").replace(/\r\n?/g, "\n").trim();
}

function toIso(day: number, month: number, year: number): string | null {
  const y = year < 100 ? 2000 + year : year;
  const iso = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isIsoDate(iso) ? iso : null;
}

export function parseWaChat(text: string, today: string): WaChatInfo {
  const parts: [number, number, number][] = [];
  const senders: string[] = [];

  for (const line of cleanChat(text).split("\n")) {
    for (const re of PATTERNS) {
      const m = re.exec(line.trim());
      if (!m) continue;
      parts.push([Number(m[1]), Number(m[2]), Number(m[3])]);
      const name = m[4].trim();
      if (name && !senders.includes(name)) senders.push(name);
      break;
    }
  }

  // HP Indonesia biasanya hari/bulan; pakai bulan/hari hanya kalau itu yang masuk akal
  // (mis. ada "10/29/26", atau hasil hari/bulan jatuh di masa depan).
  const read = (dayFirst: boolean) =>
    parts.map(([a, b, y]) => (dayFirst ? toIso(a, b, y) : toIso(b, a, y)));
  const fits = (dates: (string | null)[]) => dates.filter((d) => d !== null && d <= today).length;
  const dmy = read(true);
  const mdy = read(false);
  const dates = (fits(mdy) > fits(dmy) ? mdy : dmy).filter((d): d is string => d !== null && d <= today);
  dates.sort();

  return { firstDate: dates[0] ?? null, lastDate: dates.at(-1) ?? null, senders };
}

/** Nama pengirim yang berupa nomor telepon (kontak belum disimpan). */
export function phoneSenders(info: WaChatInfo): string[] {
  return info.senders.filter((s) => /^\+?\d[\d\s().-]{7,}$/.test(s));
}
