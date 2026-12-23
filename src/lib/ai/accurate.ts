import "server-only";
import { createHmac } from "node:crypto";
import { rahasia } from "./rahasia";

// Accurate Online langsung (API resmi). Untuk AI HANYA BACA; jalur tulis hanya kirimDokumen() dan hapusDokumen(), dipanggil tombol user. Token yang sama sebenarnya bisa menyimpan dan menghapus dokumen, jadi:
// alamat yang bisa dipanggil terkunci di BACA, nilainya tidak pernah datang dari AI, dan token tidak pernah masuk ke percakapan.
const JENIS = { quotation: "sales-quotation", quo: "sales-quotation", sales_order: "sales-order", so: "sales-order", ro: "purchase-requisition" } as const;
export type JenisDokumen = keyof typeof JENIS;
const BACA = new Set(["project/list.do", "customer/list.do", "item/list.do", ...Object.values(JENIS).flatMap((k) => [`${k}/list.do`, `${k}/detail.do`])]);

export const accurateAktif = () => Boolean(rahasia("ACCURATE_API_TOKEN") && rahasia("ACCURATE_SIGNATURE_SECRET"));

type Isi = Record<string, unknown>;

function kepalaTanda() {
  // Format dd/mm/yyyy hh:mm:ss waktu Jakarta, sama dengan yang ditandatangani.
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "medium" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const ts = `${p.day}/${p.month}/${p.year.length === 2 ? "20" + p.year : p.year} ${p.hour}:${p.minute}:${p.second}`;
  return {
    Authorization: `Bearer ${rahasia("ACCURATE_API_TOKEN")}`, "X-Api-Timestamp": ts,
    "X-Api-Signature": createHmac("sha256", rahasia("ACCURATE_SIGNATURE_SECRET")).update(ts).digest("base64"),
  };
}

async function panggil(url: string, method: "GET" | "POST" = "GET"): Promise<Isi> {
  for (let coba = 0; ; coba++) {
    try {
      const r = await fetch(url, { method, cache: "no-store", signal: AbortSignal.timeout(12_000), headers: kepalaTanda() });
      if (!r.ok) throw new Error(`Accurate HTTP ${r.status}`);
      const j = (await r.json()) as Isi;
      if (!j.s) return { tidak: String(Array.isArray(j.d) ? j.d.join("; ") : j.d).slice(0, 200) };
      return j;
    } catch (e) {
      if (coba >= 2) throw e;
      await new Promise((s) => setTimeout(s, 600 * (coba + 1)));
    }
  }
}

let host = "", hostSampai = 0;
async function alamat() {
  if (!host || Date.now() > hostSampai) {
    const j = await panggil("https://account.accurate.id/api/api-token.do", "POST"); // satu-satunya POST: menanyakan alamat server database
    const h = String((((j.d as Isi)?.database as Isi) ?? {}).host ?? "");
    if (!/^https:\/\/[a-z0-9-]+\.accurate\.id$/.test(h)) throw new Error("Alamat server Accurate tidak dikenal.");
    host = h; hostSampai = Date.now() + 6 * 3600e3;
  }
  return host;
}
async function baca(jalur: string, q: Record<string, string>) {
  if (!BACA.has(jalur)) throw new Error("Jalur Accurate tidak diizinkan.");
  return panggil(`${await alamat()}/accurate/api/${jalur}?${new URLSearchParams(q)}`);
}

const tgl = (iso: string) => iso.split("-").reverse().join("/");
const nama = (x: unknown) => String((x as Isi | null)?.name ?? "");

/** Ringkasan dokumen: tanpa kontak, alamat, atau harga modal. */
const kepala = (d: Isi) => ({
  number: d.number, date: d.transDate, status: d.statusName, client: nama(d.customer) || undefined, total: d.totalAmount, description: d.description,
});

export async function daftarDokumen(jenis: JenisDokumen, a: { dari?: string; sampai?: string; klien?: string }) {
  const q: Record<string, string> = {
    fields: "number,transDate,statusName,totalAmount,description" + (jenis === "ro" ? "" : ",customer"), "sp.pageSize": "50", "sp.sort": "transDate|desc",
  };
  if (a.dari || a.sampai) {
    q["filter.transDate.op"] = "BETWEEN";
    q["filter.transDate.val[0]"] = tgl(a.dari || "2020-01-01");
    q["filter.transDate.val[1]"] = tgl(a.sampai || "2099-12-31");
  }
  if (a.klien && jenis !== "ro") {
    const c = await baca("customer/list.do", { fields: "id,name", "filter.keywords.op": "CONTAIN", "filter.keywords.val": a.klien, "sp.pageSize": "15" });
    const ids = ((c.d as Isi[]) ?? []).map((x) => String(x.id));
    if (!ids.length) return { total: 0, documents: [], note: `No Accurate customer matches "${a.klien}".` };
    ids.forEach((v, i) => { q[`filter.customerId.val[${i}]`] = v; });
  }
  const j = await baca(`${JENIS[jenis]}/list.do`, q);
  if (j.tidak) return { error: j.tidak };
  return { total: (j.sp as Isi)?.rowCount, documents: ((j.d as Isi[]) ?? []).map(kepala) };
}

export async function isiDokumen(jenis: JenisDokumen, nomor: string, lengkap = false) {
  const j = await baca(`${JENIS[jenis]}/detail.do`, { number: nomor });
  if (j.tidak) return { error: j.tidak };
  const d = j.d as Isi;
  return {
    ...kepala(d), subtotal: d.subTotal, discount: d.cashDiscount, tax: d.tax1Amount, percent_processed: d.percentShipped,
    last_update: d.lastUpdate, currency: (d.currency as Isi)?.code,
    // Hanya untuk menyusun penawaran baru dari yang lama.
    ...(lengkap && jenis !== "ro" && { customer_no: (d.customer as Isi)?.customerNo, consultant: d.charField1, project_type: d.charField2, location: d.charField3, lead_time: d.charField5, installation: d.charField6, payment_terms: d.charField8 }),
    items: ((d.detailItem as Isi[]) ?? []).slice(0, 80).map((i, n) => ({
      ...(lengkap && { line: n + 1, item_no: (i.item as Isi)?.no, area: i.charField1 || undefined, salesperson: i.salesmanName || undefined }),
      item: i.detailName || nama(i.item), qty: i.quantity, unit: nama(i.itemUnit), price: i.unitPrice, discount: i.itemCashDiscount || i.itemDiscPercent || undefined,
      total: i.totalPrice, jo: nama(i.project) || (i.project as Isi)?.no || undefined, note: i.detailNotes || undefined,
    })),
  };
}

export async function stok(kata: string) {
  const j = await baca("item/list.do", { fields: "no,name,quantity,availableToSell", "filter.keywords.op": "CONTAIN", "filter.keywords.val": kata, "sp.pageSize": "40" });
  if (j.tidak) return { error: j.tidak };
  return { total: (j.sp as Isi)?.rowCount, items: ((j.d as Isi[]) ?? []).map((i) => ({ code: i.no, name: i.name, qty_on_hand: i.quantity, available_to_sell: i.availableToSell })) };
}

export async function cariPelanggan(kata: string) {
  const j = await baca("customer/list.do", { fields: "customerNo,name", "filter.keywords.op": "CONTAIN", "filter.keywords.val": kata, "sp.pageSize": "25" });
  if (j.tidak) return { error: j.tidak };
  return { total: (j.sp as Isi)?.rowCount, customers: ((j.d as Isi[]) ?? []).map((c) => ({ customer_no: c.customerNo, name: c.name })) };
}
export async function pelangganTepat(nomor: string) {
  const j = await baca("customer/list.do", { fields: "customerNo,name", "filter.keywords.op": "CONTAIN", "filter.keywords.val": nomor, "sp.pageSize": "100" });
  return String(((j.d as Isi[]) ?? []).find((c) => c.customerNo === nomor)?.name ?? "") || null;
}
export async function barangTepat(no: string) {
  const j = await baca("item/list.do", { fields: "no,name,unit1,unit2,unit3", "filter.keywords.op": "CONTAIN", "filter.keywords.val": no, "sp.pageSize": "100" });
  const x = ((j.d as Isi[]) ?? []).find((i) => i.no === no);
  return x ? { no, nama: String(x.name), satuan: [x.unit1, x.unit2, x.unit3].map((u) => nama(u)).filter((u): u is string => Boolean(u)) } : null;
}
export async function cariBarang(kata: string) {
  const j = await baca("item/list.do", { fields: "no,name,unit1,unit2", "filter.keywords.op": "CONTAIN", "filter.keywords.val": kata, "sp.pageSize": "40" });
  if (j.tidak) return { error: j.tidak };
  return { total: (j.sp as Isi)?.rowCount, items: ((j.d as Isi[]) ?? []).map((i) => ({ item_no: i.no, name: i.name, units: [nama(i.unit1), nama(i.unit2)].filter(Boolean) })) };
}
export async function cariJo(kata: string) {
  const j = await baca("project/list.do", { fields: "no,name,description", "filter.keywords.op": "CONTAIN", "filter.keywords.val": kata, "sp.pageSize": "30" });
  if (j.tidak) return { error: j.tidak };
  return { total: (j.sp as Isi)?.rowCount, jo: ((j.d as Isi[]) ?? []).map((x) => ({ jo_number: String(x.no), project: String(x.name), description: x.description })) };
}
/** Dokumen apa adanya, untuk revisi dan untuk membuat SO dari penawaran. null = tidak ada. */
export async function mentah(jenis: JenisDokumen, nomor: string): Promise<Isi | null> {
  const j = await baca(`${JENIS[jenis]}/detail.do`, { number: nomor }), d = j.tidak ? null : (j.d as Isi);
  return d?.number === nomor ? d : null;
}
/** Semua nomor satu seri di tahun itu. Gagal membaca = error, supaya nomor tidak pernah ditebak. */
export async function daftarNomor(jenis: "quo" | "ro", seri: string, iso: string): Promise<string[]> {
  const out: string[] = [];
  for (let hal = 1; hal <= 20; hal++) {
    const j = await baca(`${JENIS[jenis]}/list.do`, { fields: "number", "filter.keywords.op": "CONTAIN", "filter.keywords.val": `${jenis.toUpperCase()}/${seri}/${iso.slice(2, 4)}`, "sp.pageSize": "100", "sp.page": String(hal), "sp.sort": "id|desc" });
    if (j.tidak) throw new Error(String(j.tidak));
    out.push(...((j.d as Isi[]) ?? []).map((x) => String(x.number)));
    if (hal >= Number((j.sp as Isi)?.pageCount ?? 1)) return out;
  }
  throw new Error("Daftar nomor terlalu panjang.");
}

export type HasilKirim = { hasil: "dibuat"; id: number; dok: Isi | null } | { hasil: "ditolak"; pesan: string } | { hasil: "tidak pasti" };
/** Jalur tulis: kirimDokumen() dan hapusDokumen(), hanya dipanggil tombol user. Dikirim sekali, tidak pernah diulang: sesudah koneksi putus, dokumennya bisa saja sudah tersimpan.
 * ACCURATE_UJI_SIMPAN = server tiruan untuk uji di laptop (uji-dokumen.mjs); tidak pernah diisi di Vercel. */
export async function kirimDokumen(jenis: JenisDokumen, isian: Isi): Promise<HasilKirim> {
  let j: Isi, url: string;
  try { url = `${process.env.ACCURATE_UJI_SIMPAN || (await alamat())}/accurate/api/${JENIS[jenis]}/save.do`; } catch { return { hasil: "ditolak", pesan: "Accurate did not answer." }; }
  try {
    const r = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(45_000), headers: { ...kepalaTanda(), "Content-Type": "application/json" }, body: JSON.stringify(isian) });
    if (r.status >= 500 || r.status === 408) return { hasil: "tidak pasti" }; // gerbang menyerah menunggu: dokumennya bisa saja tetap tersimpan
    if (r.status >= 400) return { hasil: "ditolak", pesan: `HTTP ${r.status}` };
    j = (await r.json()) as Isi;
  } catch (e) { console.error("accurate: simpan", jenis, (e as Error).message); return { hasil: "tidak pasti" }; }
  if (!j.s) return { hasil: "ditolak", pesan: String(Array.isArray(j.d) ? j.d.join("; ") : j.d).slice(0, 300) };
  const id = Number((j.r as Isi)?.id), ulang = await baca(`${JENIS[jenis]}/detail.do`, { id: String(id) }).catch(() => null);
  return { hasil: "dibuat", id, dok: ulang && !ulang.tidak ? (ulang.d as Isi) : null };
}
/** Hapus satu dokumen; sekali kirim. Koneksi putus = dicek apakah dokumennya masih ada. */
export async function hapusDokumen(jenis: JenisDokumen, id: number, nomor: string): Promise<{ ok: boolean; pesan: string }> {
  try {
    const r = await fetch(`${process.env.ACCURATE_UJI_SIMPAN || (await alamat())}/accurate/api/${JENIS[jenis]}/delete.do?id=${id}`, { method: "DELETE", cache: "no-store", signal: AbortSignal.timeout(45_000), headers: kepalaTanda() });
    const j = (await r.json()) as Isi;
    return j.s ? { ok: true, pesan: "" } : { ok: false, pesan: `Accurate refused it: ${String(Array.isArray(j.d) ? j.d.join("; ") : j.d).slice(0, 300)}` };
  } catch (e) {
    console.error("accurate: hapus", jenis, (e as Error).message);
    const masih = await mentah(jenis, nomor).then((d) => d !== null, () => null);
    return masih === false ? { ok: true, pesan: "" } : { ok: false, pesan: masih ? "The connection dropped and the document is still there." : "The connection dropped. Check in Accurate whether the document still exists." };
  }
}
