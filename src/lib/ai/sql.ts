import "server-only";
import { Worker } from "node:worker_threads";
import type { Tabel } from "./tabel";

// SQL dari AI dijalankan di SQLite dalam memori (salinan data, dibuang sesudah satu pertanyaan), di thread terpisah supaya
// query yang tidak selesai-selesai bisa dihentikan tanpa mengganggu user lain. Hanya SELECT; ATTACH dan extension tidak bisa.
const KODE = `
const { parentPort, workerData } = require("node:worker_threads");
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(":memory:");
const skema = [];
for (const [nama, baris] of Object.entries(JSON.parse(workerData))) {
  const kolom = [...new Set(baris.flatMap((b) => Object.keys(b)))];
  if (!kolom.length) continue;
  const tipe = (k) => baris.every((b) => b[k] == null || typeof b[k] === "number") ? "REAL" : "TEXT";
  db.exec("CREATE TABLE " + nama + " (" + kolom.map((k) => k + " " + tipe(k)).join(", ") + ")");
  const isi = db.prepare("INSERT INTO " + nama + " VALUES (" + kolom.map(() => "?").join(",") + ")");
  db.exec("BEGIN");
  for (const b of baris) isi.run(...kolom.map((k) => { const v = b[k]; return v == null ? null : typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "object" ? JSON.stringify(v) : String(v); }));
  db.exec("COMMIT");
}
db.exec("PRAGMA query_only = 1");
parentPort.postMessage({ siap: true });
parentPort.on("message", ({ id, sql }) => {
  try {
    const baris = []; let lebih = false;
    for (const b of db.prepare(sql).iterate()) { if (baris.length >= 200) { lebih = true; break; } baris.push(Object.values(b).length ? b : {}); }
    parentPort.postMessage({ id, baris, lebih });
  } catch (e) { parentPort.postMessage({ id, salah: String(e.message).slice(0, 300) }); }
});
`;

export type HasilSql = { rows?: Record<string, unknown>[]; truncated?: string; error?: string };

export function bukaSql(tabel: Tabel, batasMs = 6000) {
  let w: Worker | null = null, no = 0;
  const json = JSON.stringify(tabel);
  const mulai = () => (w ??= new Worker(KODE, { eval: true, workerData: json, resourceLimits: { maxOldGenerationSizeMb: 256 } }));
  const tutup = async () => { const x = w; w = null; await x?.terminate(); };
  async function jalankan(sql: string): Promise<HasilSql> {
    const s = sql.trim().replace(/;\s*$/, "");
    if (!/^(select|with)\b/i.test(s)) return { error: "Only SELECT is allowed." };
    const id = ++no, kerja = mulai();
    return new Promise((ok) => {
      const selesai = (h: HasilSql) => { clearTimeout(jam); kerja.off("message", pesan); kerja.off("error", rusak); ok(h); };
      const pesan = (m: { id?: number; baris?: Record<string, unknown>[]; lebih?: boolean; salah?: string }) => {
        if (m.id !== id) return;
        selesai(m.salah ? { error: m.salah } : { rows: m.baris, ...(m.lebih ? { truncated: "Only the first 200 rows. Aggregate or filter." } : {}) });
      };
      const rusak = (e: Error) => { w = null; selesai({ error: e.message.slice(0, 200) }); };
      const jam = setTimeout(() => { void tutup(); selesai({ error: "Query took too long. Simplify it." }); }, batasMs);
      kerja.on("message", pesan); kerja.on("error", rusak);
      kerja.postMessage({ id, sql: s });
    });
  }
  return { jalankan, tutup };
}
