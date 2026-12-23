import "server-only";
import type { ZodError } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { type HasilKirim, barangTepat, cariJo, daftarNomor, hapusDokumen, kirimDokumen, mentah, pelangganTepat } from "./accurate";
import { type Baris, SALES, SERI, barisCetak, hitungBaris, hitungQty, jumlahkan, nomorSesudah, pasangkan, salesBawaan, usulanHapus, usulanQuo, usulanRo, usulanSo } from "./dokumen-hitung";

type Isi = Record<string, unknown>;
export type Jenis = "quo" | "so" | "ro";
/** Revisi: dokumen yang diubah, versinya saat draft disusun, dan baris lama yang dibuang. */
type Ubah = { id: number; versi: number; nomor?: string; pakai: number[]; hapus: number[] } | null;
type BarisRo = { asal: number; item_no: string; item: string; notes: string; qty: number; unit: string };
type Umum = { date: string; number: string; series: string; ubah: Ubah };
export type DrafQuo = Umum & {
  jenis: "quo"; customer_no: string; customer: string; description: string; consultant: string; project_type: string; location: string; lead_time: string; installation: string; payment_terms: string;
  valid: string; phone: string; salesperson: string; lines: Baris[]; subtotal: number; ppn: number; total: number; total_lama: number | null;
  /** Ganti klien: Accurate tidak mengizinkan di dokumen lama, jadi dibuat ulang dengan nomor yang sama. */
  ganti?: { id: number; versi: number; dari: string } | null;
  /** Dari dokumen lama: kolom Ref dan termin Accurate, supaya tidak hilang waktu direvisi. */
  ref?: string; termin?: string;
};
export type DrafRo = Umum & { jenis: "ro"; as_draft: boolean; title: string; quotation: string; jo: string; project: string; lines: BarisRo[] };
export type DrafSo = Umum & { jenis: "so"; customer: string; description: string; po_number: string; total: number; versi_quo: number; lines: Baris[] };
export type DrafHapus = Umum & { jenis: "hapus"; target: Jenis; id: number; versi: number; customer: string; description: string; total: number | null; lines: BarisRo[] };
export type Draf = DrafQuo | DrafRo | DrafSo | DrafHapus;
type Tersusun = { error: string } | { id: string; draf: Draf };

const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const keIso = (s: unknown) => String(s).split("/").reverse().join("-"), keId = (s: string) => s.split("-").reverse().join("/");
const teks = (x: unknown) => (typeof x === "string" ? x : ""), angka = (x: unknown) => Number(x) || 0;
const salah = (e: ZodError) => ({ error: "Invalid draft: " + e.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
const barisLama = (d: Isi) => (d.detailItem as Isi[]) ?? [];
const seriDari = (nomor: string) => SERI.find((s) => nomor.split("/")[1] === s) ?? null;
const terproses = (d: Isi) => ["PROCEED", "DONE", "CLOSED"].includes(String(d.status)) || barisLama(d).some((l) => l.closed || angka(l.orderedQuantity) > 0 || angka(l.receivedQuantity) > 0);

/** Mata uang asing, PPN selain 11%, atau baris tanpa PPN: draft di sini selalu rupiah + PPN 11%, jadi dokumen seperti ini ditolak daripada berubah diam-diam. */
const pajakLain = (d: Isi) => { const uang = teks((d.currency as Isi)?.code); return Boolean(uang && uang !== "IDR") || angka(d.tax1Rate) !== 11 || barisLama(d).some((l) => l.useTax1 === false); };

/** Baris pertama keterangan RO; nomor QUO dan JO punya barisnya sendiri. */
const judulRo = (s: string) => s.split("\n")[0].replace(/[\s|,·-]*(QUO\/|(KMP|SKT) (PPN )?JO\d).*$/, "").trim() || s;

async function simpanDraf(userId: string, draf: Draf): Promise<Tersusun> {
  const { data, error } = await createAdminClient().from("ai_draf").insert({ user_id: userId, jenis: draf.jenis, isi: draf }).select("id").single();
  return error ? { error: "The draft could not be stored. Try again." } : { id: data.id, draf };
}
async function semuaBarang(l: { item_no: string }[]) {
  const x = await Promise.all([...new Set(l.map((b) => b.item_no))].map(barangTepat));
  return new Map(x.filter((b) => b !== null).map((b) => [b.no, b]));
}

/** Dipanggil AI: memeriksa dan menghitung, lalu menyimpan draft di database KITA. Tidak menulis apa pun ke Accurate. */
export async function susunQuo(userId: string, arg: unknown): Promise<Tersusun> {
  const p = usulanQuo.safeParse(arg); if (!p.success) return salah(p.error);
  const u = p.data, lama = u.revise ? await mentah("quo", u.revise) : null;
  if (u.revise && !lama) return { error: `${u.revise} does not exist in Accurate.` };
  if (lama && terproses(lama)) return { error: `${u.revise} already has a sales order, so it cannot be changed yet. Offer to delete the sales order first (draft_delete, kind so); after that the quotation can be revised and the sales order made again.` };
  const series = lama ? seriDari(u.revise!) : (u.series ?? null), klienLama = teks((lama?.customer as Isi)?.customerNo), klienNo = u.customer_no || klienLama, ganti = Boolean(lama) && klienNo !== klienLama, description = u.description || teks(lama?.description);
  if (!series) return { error: "series is missing or not one of " + SERI.join(", ") };
  if (!klienNo) return { error: "customer_no is missing. Use accurate_customers." };
  if (!description) return { error: "description (project name) is missing." };
  if (lama && (angka(lama.cashDiscount) || lama.inclusiveTax || !lama.taxable || pajakLain(lama))) return { error: "This quotation has a total discount, another currency, or a different tax setting, so it must be revised in Accurate itself." };
  const date = u.date ?? (lama ? keIso(lama.transDate) : hariIni());
  const [customer, nomor, barang] = await Promise.all([lama && !ganti ? teks((lama.customer as Isi)?.name) : pelangganTepat(klienNo), lama ? [] : daftarNomor("quo", series, date), semuaBarang(u.lines)]);
  const panjang = u.lines.findIndex((l) => l.notes && barisCetak(l.notes) > 3 && l.notes !== teks(lama && barisLama(lama)[(l.original_line ?? 0) - 1]?.detailNotes));
  if (panjang >= 0) return { error: `Line ${panjang + 1}: the notes need more than 3 printed lines (about 42 characters each), and then Accurate prints none of them. Shorten, e.g. "Opsi : SC424 / SC434 / SC341" on one line.` };
  if (!customer) return { error: `Customer number ${klienNo} does not exist in Accurate. Use accurate_customers.` };
  try {
    const lines = hitungBaris(u.lines, barang), pasang = lines.some((l) => /^100\d{3}$/.test(l.item_no)); // barang pasang di Accurate selalu 100xxx
    const h = (baru: string | undefined, kolom: string, bawaan: string) => baru || teks(lama?.[kolom]) || (lama ? "" : bawaan);
    const sales = u.salesperson ?? (lama ? teks(barisLama(lama)[0]?.salesmanName) : salesBawaan(series));
    return await simpanDraf(userId, {
      jenis: "quo", series, date, number: u.revise ?? nomorSesudah("QUO", series, date, nomor), customer_no: klienNo, customer, description,
      ubah: lama && !ganti ? { id: angka(lama.id), versi: angka(lama.optLock), ...pasangkan(lines.map((l) => l.asal), barisLama(lama).map((l) => angka(l.id))) } : null,
      ganti: lama && ganti ? { id: angka(lama.id), versi: angka(lama.optLock), dari: teks((lama.customer as Isi)?.name) } : null,
      ref: h(undefined, "charField4", ""), termin: teks((lama?.paymentTerm as Isi)?.name) || "C.O.D",
      consultant: h(u.consultant, "charField1", ""), project_type: h(u.project_type, "charField2", ""), location: h(u.location, "charField3", ""),
      lead_time: h(u.lead_time, "charField5", "Ready material 5-10 working days. Indent 15-20 Working days"),
      installation: h(u.installation, "charField6", pasang ? "Based on schedule confirmation" : "Material Only"),
      valid: h(undefined, "charField7", "14 working days from quotation date (Please reconfirm after)"),
      payment_terms: h(u.payment_terms, "charField8", pasang ? "85% Downpayment - 15% After installation" : "85% Downpayment - 15% Before Delivery"),
      phone: u.salesperson || !lama ? (SALES[sales as keyof typeof SALES]?.hp ?? "") : teks(lama.charField9), salesperson: sales, lines, ...jumlahkan(lines), total_lama: lama ? angka(lama.totalAmount) : null,
    });
  } catch (e) { return { error: (e as Error).message }; }
}

export async function susunRo(userId: string, arg: unknown): Promise<Tersusun> {
  const p = usulanRo.safeParse(arg); if (!p.success) return salah(p.error);
  const u = p.data, lama = u.revise ? await mentah("ro", u.revise) : null;
  if (u.revise && !lama) return { error: `${u.revise} does not exist in Accurate.` };
  if (lama && terproses(lama)) return { error: `${u.revise} is already ordered or received. The purchase order and receipt have to be removed in Accurate first (not possible here); then the same RO can be revised. Do not make a new RO for a revision.` };
  // RO draf (DFT.xxxxx) belum punya nomor seri; dijadikan RO sungguhan = nomor seri berikutnya, tanggal hari ini.
  const dariDraf = Boolean(lama) && teks(lama!.approvalStatus) === "DRAFT", draf = u.as_draft;
  if (draf && lama && !dariDraf) return { error: `${u.revise} is already a real RO and cannot become a draft again.` };
  const jadi = dariDraf && !draf, series = (lama && !dariDraf ? seriDari(u.revise!) : null) ?? u.series ?? (u.quotation_number ? seriDari(u.quotation_number) : null), date = u.date ?? (lama && !jadi ? keIso(lama.transDate) : hariIni());
  if (!series) return { error: "series is missing or not one of " + SERI.join(", ") };
  const [quo, jo, nomor, barang] = await Promise.all([u.quotation_number ? mentah("quo", u.quotation_number) : null, u.jo_number ? cariJo(u.jo_number) : null, (lama && !jadi) || draf ? [] : daftarNomor("ro", series, date), semuaBarang(u.lines)]);
  if (u.quotation_number && !quo) return { error: `${u.quotation_number} does not exist in Accurate.` };
  const tepat = jo && "jo" in jo ? jo.jo!.find((x) => x.jo_number === u.jo_number) : null;
  if (u.jo_number && !tepat) return { error: `JO ${u.jo_number} does not exist in Accurate. Use accurate_jo.` };
  try {
    const q = hitungQty(u.lines, barang), lines = u.lines.map((l, i) => ({ asal: l.original_line ?? 0, item_no: l.item_no, notes: l.notes ?? "", ...q[i] }));
    return await simpanDraf(userId, {
      jenis: "ro", as_draft: draf, series, date, number: jadi || !u.revise ? (draf ? "" : nomorSesudah("RO", series, date, nomor)) : u.revise, title: judulRo(u.title), quotation: u.quotation_number ?? "", jo: tepat?.jo_number ?? "", project: tepat?.project ?? "", lines,
      ubah: lama && { id: angka(lama.id), versi: angka(lama.optLock), nomor: u.revise!, ...pasangkan(lines.map((l) => l.asal), barisLama(lama).map((l) => angka(l.id))) },
    });
  } catch (e) { return { error: (e as Error).message }; }
}

/** SO selalu salinan persis dari penawaran, dengan nomor yang sama. */
export async function susunSo(userId: string, arg: unknown): Promise<Tersusun> {
  const p = usulanSo.safeParse(arg); if (!p.success) return salah(p.error);
  const u = p.data, series = seriDari(u.quotation_number), [q, ada] = await Promise.all([mentah("quo", u.quotation_number), mentah("so", u.quotation_number)]);
  if (!q || !series) return { error: `${u.quotation_number} does not exist in Accurate.` };
  if (ada || terproses(q)) return { error: `${u.quotation_number} already has a sales order.` };
  if (angka(q.cashDiscount) || angka(q.totalExpense) || q.inclusiveTax || !q.taxable || pajakLain(q)) return { error: "This quotation has a total discount, extra costs, another currency, or a different tax setting, so its sales order must be made in Accurate itself." };
  // Aturan user: sampai 5 Jan 2027 tanggal SO = tanggal QUO; mulai 6 Jan 2027 = tanggal PO/DP.
  if (hariIni() >= "2027-01-06" && !u.date) return { error: "date is missing: ask for the date of the PO or down payment." };
  const lines: Baris[] = barisLama(q).map((l) => ({
    asal: angka(l.id), area: teks(l.charField1), item_no: teks((l.item as Isi)?.no), item: teks(l.detailName), notes: teks(l.detailNotes), qty: angka(l.quantity), unit: teks((l.itemUnit as Isi)?.name),
    price: angka(l.unitPrice), discount_percent: angka(l.itemDiscPercent), discount_rp: angka(l.itemDiscPercent) ? 0 : angka(l.itemCashDiscount), total: angka(l.totalPrice),
  }));
  if (barisLama(q).some((l) => String(l.itemDiscPercent ?? "").includes("+"))) return { error: "This quotation has a stacked discount, so its sales order must be made in Accurate itself." };
  return simpanDraf(userId, { jenis: "so", series, date: u.date ?? keIso(q.transDate), number: u.quotation_number, ubah: null, customer: teks((q.customer as Isi)?.name), description: teks(q.description), po_number: u.po_number ?? "", total: angka(q.totalAmount), versi_quo: angka(q.optLock), lines });
}

/** Alasan dokumen tidak boleh dihapus dari sini, atau "" kalau boleh. */
function halangan(target: Jenis, d: Isi) {
  if (target === "quo" && terproses(d)) return `${d.number} has a sales order. Delete the sales order first.`;
  if (target === "ro" && terproses(d)) return `${d.number} is already ordered or received, so the purchase order and receipt must be removed in Accurate first.`;
  if (target === "so" && (String(d.status) !== "QUEUE" || angka(d.totalDownPayment) || angka(d.percentShipped))) return `${d.number} already has a down payment, delivery, or invoice, so it must be handled by Finance in Accurate.`;
  return "";
}
export async function susunHapus(userId: string, arg: unknown): Promise<Tersusun> {
  const p = usulanHapus.safeParse(arg); if (!p.success) return salah(p.error);
  const { kind: target, number } = p.data, d = await mentah(target, number);
  if (!d) return { error: `${number} does not exist in Accurate as ${target.toUpperCase()}.` };
  const alasan = halangan(target, d); if (alasan) return { error: alasan };
  return simpanDraf(userId, {
    jenis: "hapus", target, id: angka(d.id), versi: angka(d.optLock), number, series: seriDari(number) ?? "", date: keIso(d.transDate), ubah: null, customer: teks((d.customer as Isi)?.name), description: teks(d.description), total: target === "ro" ? null : angka(d.totalAmount),
    lines: barisLama(d).map((l) => ({ asal: 0, item_no: teks((l.item as Isi)?.no), item: teks(l.detailName), notes: teks(l.detailNotes), qty: angka(l.quantity), unit: teks((l.itemUnit as Isi)?.name) })),
  });
}

export async function bacaDraf(userId: string, id: string): Promise<{ isi: Draf; status: string; nomor: string | null } | null> {
  const { data } = await createAdminClient().from("ai_draf").select("isi, status, nomor").eq("id", id).eq("user_id", userId).maybeSingle();
  return data as { isi: Draf; status: string; nomor: string | null } | null;
}

const buang = (u: Ubah) => (u?.hapus ?? []).map((id) => ({ id, _status: "delete" }));
const diskon = (l: Baris, ubah: boolean) => (l.discount_percent ? { itemDiscPercent: String(l.discount_percent) } : l.discount_rp ? { itemCashDiscount: l.discount_rp } : ubah ? { itemDiscPercent: "", itemCashDiscount: 0 } : {});
/** Bentuk isian save.do. Kolom QUO: 1 consultant, 2 jenis proyek, 3 lokasi, 4 ref, 5 lead time, 6 pemasangan, 7 masa berlaku, 8 pembayaran, 9 HP sales; baris 1 = area. */
export function isianQuo(d: DrafQuo, nomor: string): Isi {
  const s = SALES[d.salesperson as keyof typeof SALES];
  return {
    ...(d.ubah && { id: d.ubah.id }), customerNo: d.customer_no, number: nomor, transDate: keId(d.date), description: d.description, paymentTermName: d.termin || "C.O.D", taxable: true, inclusiveTax: false,
    ...(d.ref !== undefined && { charField4: d.ref }), charField1: d.consultant, charField2: d.project_type, charField3: d.location, charField5: d.lead_time, charField6: d.installation, charField7: d.valid, charField8: d.payment_terms, charField9: d.phone,
    detailItem: [...d.lines.map((l, i) => ({
      ...(d.ubah?.pakai[i] && { id: d.ubah.pakai[i] }), itemNo: l.item_no, unitPrice: l.price, quantity: l.qty, itemUnitName: l.unit, detailName: l.item, detailNotes: l.notes, charField1: l.area, useTax1: true,
      ...(s && { salesmanListNumber: [s.nomor] }), ...diskon(l, Boolean(d.ubah)),
    })), ...buang(d.ubah)],
  };
}
export function isianRo(d: DrafRo, nomor: string): Isi {
  return {
    ...(d.ubah && { id: d.ubah.id }), ...(nomor && { number: nomor }), ...(d.as_draft ? { saveAsStatusType: "DRAFT" } : d.ubah?.nomor?.startsWith("DFT") ? { saveAsStatusType: "APPROVED" } : {}), transDate: keId(d.date), requisitionType: "PURCHASE", description: [d.title, ...(d.quotation || d.jo ? [d.quotation, d.jo] : ["Blm ada QUO & JO"])].filter(Boolean).join("\n"),
    detailItem: [...d.lines.map((l, i) => ({
      ...(d.ubah?.pakai[i] && { id: d.ubah.pakai[i] }), itemNo: l.item_no, unitPrice: 0, quantity: l.qty, itemUnitName: l.unit, detailName: l.item, detailNotes: l.notes, requiredDate: keId(d.date), ...(d.jo && { projectNo: d.jo }),
    })), ...buang(d.ubah)],
  };
}
export function isianSo(d: DrafSo, q: Isi): Isi {
  const lama = barisLama(q);
  return {
    customerNo: (q.customer as Isi).customerNo, number: d.number, transDate: keId(d.date), description: d.description, paymentTermName: (q.paymentTerm as Isi)?.name ?? "C.O.D", taxable: true, inclusiveTax: false,
    toAddress: q.toAddress ?? "", ...(d.po_number && { poNumber: d.po_number }), detailExpense: [],
    ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`charField${n}`, q[`charField${n}`] ?? ""])),
    detailItem: d.lines.map((l, i) => {
      const s = SALES[teks(lama[i]?.salesmanName) as keyof typeof SALES], jo = (lama[i]?.project as Isi)?.no;
      return { itemNo: l.item_no, unitPrice: l.price, quantity: l.qty, itemUnitName: l.unit, detailName: l.item, detailNotes: l.notes, charField1: l.area, useTax1: true, salesQuotationNumber: d.number, ...(s && { salesmanListNumber: [s.nomor] }), ...(jo ? { projectNo: jo } : {}), ...diskon(l, false) };
    }),
  };
}

/** Yang tersimpan di Accurate dibandingkan lagi dengan draft; beda = diberitahukan, bukan dibetulkan diam-diam. */
export function bandingkan(d: Draf, dok: Isi | null): string {
  if (!dok) return "It was saved, but could not be read back. Please open it once in Accurate.";
  const l = barisLama(dok), beda: string[] = [];
  if (l.length !== d.lines.length) beda.push(`${l.length} lines instead of ${d.lines.length}`);
  else d.lines.forEach((b, i) => {
    if (Math.abs(angka(l[i].quantity) - b.qty) > 0.001 || (l[i].item as Isi)?.no !== b.item_no || ("price" in b && Math.abs(angka(l[i].unitPrice) - angka(b.price)) > 0.01)) beda.push(`line ${i + 1}`);
  });
  if ("total" in d && d.total !== null && Math.abs(angka(dok.totalAmount) - d.total) > 2) beda.push(`total Rp ${angka(dok.totalAmount).toLocaleString("id-ID")} instead of Rp ${d.total.toLocaleString("id-ID")}`);
  if (d.jenis === "ro" && (teks(dok.approvalStatus) === "DRAFT") !== d.as_draft) beda.push(d.as_draft ? "it is not a draft" : "it is still a draft");
  if (d.jenis === "so" && l.some((x) => !angka(x.salesQuotationDetailId))) beda.push("a line is not linked to the quotation");
  return beda.length ? `Saved, but Accurate shows a difference: ${beda.join(", ")}. Please check it in Accurate.` : "";
}

/** Ganti klien, jalur yang dulu dipakai lewat Chrome: buat yang baru dulu (nomor sementara dari Accurate), hapus yang lama, lalu pasang nomor lama. Isi lama tidak pernah hilang sebelum yang baru ada. */
async function gantiKlien(d: DrafQuo, lama: Isi): Promise<HasilKirim | { hasil: "separuh"; pesan: string }> {
  const { number: _, ...tanpaNomor } = isianQuo({ ...d, ubah: null }, ""); void _;
  const baru = await kirimDokumen("quo", tanpaNomor);
  if (baru.hasil === "tidak pasti") return { hasil: "separuh", pesan: `The connection dropped while making the replacement. ${d.number} is unchanged; check in Accurate whether a new quotation (SQ. number) for ${d.customer} exists and delete it before trying again.` };
  if (baru.hasil !== "dibuat") return baru;
  const sementara = teks(baru.dok?.number) || `id ${baru.id}`;
  if (!baru.dok) return { hasil: "separuh", pesan: `The replacement was saved, but could not be read back. ${d.number} is unchanged; check quotation ${sementara} in Accurate.` };
  const h = await hapusDokumen("quo", angka(lama.id), d.number);
  if (!h.ok) return { hasil: "separuh", pesan: `The replacement for ${d.customer} exists as ${sementara}, but the old ${d.number} was not deleted. ${h.pesan}` };
  const pakai = barisLama(baru.dok).map((l) => angka(l.id));
  const akhir = await kirimDokumen("quo", isianQuo({ ...d, ubah: { id: baru.id, versi: 0, pakai, hapus: [] } }, d.number));
  return akhir.hasil === "dibuat" ? akhir : { hasil: "separuh", pesan: `The quotation for ${d.customer} exists as ${sementara} and the old one is deleted, but the number ${d.number} was not set. Change the number in Accurate.` };
}

/** Kartu lama yang sudah digantikan: dokumen baru dari draft yang lebih baru, untuk klien / penawaran yang sama, sudah tersimpan (kejadian QUO 074: dua kartu lama masih bisa ditekan). */
async function digantikan(userId: string, id: string, d: Draf): Promise<string> {
  if ((d.jenis !== "quo" && d.jenis !== "ro") || d.ubah || (d.jenis === "quo" && d.ganti)) return "";
  const admin = createAdminClient(), { data: ini } = await admin.from("ai_draf").select("dibuat").eq("id", id).single();
  const { data, error } = await admin.from("ai_draf").select("nomor, isi").eq("user_id", userId).eq("jenis", d.jenis).eq("status", "dibuat").gt("dibuat", ini?.dibuat ?? new Date().toISOString()).limit(50);
  if (error) throw new Error(error.message);
  const kunci = (x: Draf) => (x.jenis === "quo" ? `${x.series}|${x.customer_no}` : x.jenis === "ro" ? `${x.series}|${x.quotation}|${x.title}` : "");
  const baru = data.find((x) => { const y = x.isi as Draf; return "ubah" in y && !y.ubah && kunci(y) === kunci(d); });
  return baru ? `This is an older card: a newer version was already saved as ${baru.nomor}. If you really want a second document, ask me to prepare it again.` : "";
}

export type Hasil = { ok: true; jenis: Jenis | "hapus"; nomor: string; beda: string; cetak?: boolean } | { ok: false; pesan: string };
/** Dipanggil tombol di kartu draft. Satu draft = paling banyak satu kiriman: status dikunci dulu, dan pengirimannya tidak pernah diulang. */
export async function simpanKeAccurate(userId: string, id: string): Promise<Hasil> {
  const admin = createAdminClient(), ubah = (x: object) => admin.from("ai_draf").update(x).eq("id", id);
  const { data, error } = await admin.from("ai_draf").update({ status: "proses" }).eq("id", id).eq("user_id", userId).eq("status", "menunggu").select("isi").maybeSingle();
  if (error) return { ok: false, pesan: "The draft could not be opened. Try again." };
  if (!data) {
    const lama = await bacaDraf(userId, id);
    return { ok: false, pesan: lama?.status === "dibuat" ? `Already saved as ${lama.nomor}.` : lama ? "This draft was already sent. Check in Accurate first." : "Draft not found." };
  }
  const d = data.isi as Draf, batal = async (pesan: string): Promise<Hasil> => { await ubah({ status: "menunggu" }); return { ok: false, pesan }; };
  let nomor = d.number, isian: Isi;
  try {
    const lama = await digantikan(userId, id, d); if (lama) return await batal(lama);
    if (d.jenis === "hapus") {
      const kini = await mentah(d.target, d.number);
      if (!kini) return await batal(`${d.number} no longer exists in Accurate.`);
      if (angka(kini.id) !== d.id || angka(kini.optLock) !== d.versi) return await batal(`${d.number} was changed in Accurate after this card. Ask me again.`);
      const alasan = halangan(d.target, kini); if (alasan) return await batal(alasan);
      const s = await ubah({ hasil: { salinan: kini } }); if (s.error) return await batal("The backup copy could not be stored, so nothing was deleted. Try again.");
      const h = await hapusDokumen(d.target, d.id, d.number);
      if (!h.ok) { await ubah({ status: "cek", nomor }); return { ok: false, pesan: h.pesan }; }
      await ubah({ status: "dibuat", nomor, accurate_id: d.id });
      return { ok: true, jenis: "hapus", nomor, beda: "" };
    }
    if (d.jenis === "quo" && d.ganti) {
      const kini = await mentah("quo", d.number);
      if (!kini || angka(kini.id) !== d.ganti.id || angka(kini.optLock) !== d.ganti.versi || terproses(kini)) return await batal(`${d.number} was changed in Accurate after this draft. Ask me to prepare it again.`);
      const s = await ubah({ hasil: { salinan: kini } }); if (s.error) return await batal("The backup copy could not be stored, so nothing was changed. Try again.");
      const h = await gantiKlien(d, kini);
      if (h.hasil === "ditolak") return await batal(`Accurate refused it, nothing was changed: ${h.pesan}`);
      if (h.hasil !== "dibuat") { await ubah({ status: "cek", nomor }); return { ok: false, pesan: "pesan" in h ? h.pesan : "Check in Accurate." }; }
      await ubah({ status: "dibuat", nomor, accurate_id: h.id });
      return { ok: true, jenis: "quo", nomor, beda: bandingkan(d, h.dok) };
    }
    if (d.jenis === "so") {
      const [q, ada] = await Promise.all([mentah("quo", d.number), mentah("so", d.number)]);
      if (ada) return await batal(`${d.number} already has a sales order.`);
      if (!q || angka(q.optLock) !== d.versi_quo) return await batal(`${d.number} was changed in Accurate after this draft. Ask me to prepare it again.`);
      isian = isianSo(d, q);
    } else {
      if (d.ubah) {
        const kini = await mentah(d.jenis, d.ubah.nomor ?? d.number);
        if (!kini || angka(kini.id) !== d.ubah.id || angka(kini.optLock) !== d.ubah.versi || terproses(kini)) return await batal(`${d.number} was changed in Accurate after this draft. Ask me to prepare it again.`);
      }
      if ((!d.ubah || d.ubah.nomor?.startsWith("DFT")) && !(d.jenis === "ro" && d.as_draft)) nomor = nomorSesudah(d.jenis === "quo" ? "QUO" : "RO", d.series, d.date, await daftarNomor(d.jenis, d.series, d.date)); // bisa sudah dipakai orang lain sejak draft dibuat
      isian = d.jenis === "quo" ? isianQuo(d, nomor) : isianRo(d, nomor);
    }
  } catch { return batal("Accurate did not answer. Nothing was saved, try again."); }
  let h: HasilKirim = await kirimDokumen(d.jenis, isian);
  if (h.hasil === "tidak pasti" && nomor) { // sudah tersimpan atau belum? dicek dari nomornya, supaya tidak dibuat dua kali
    const ada = await mentah(d.jenis, nomor).catch(() => null);
    if (ada && (!d.ubah || angka(ada.optLock) !== d.ubah.versi || angka(ada.id) !== d.ubah.id) && !bandingkan(d, ada)) h = { hasil: "dibuat", id: angka(ada.id), dok: ada };
  }
  if (h.hasil === "ditolak") return batal(`Accurate refused it, nothing was saved: ${h.pesan}`);
  if (h.hasil === "tidak pasti") { await ubah({ status: "cek", nomor }); return { ok: false, pesan: `The connection dropped while saving ${nomor || "the draft"}. Check it in Accurate before trying again.` }; }
  nomor = teks(h.dok?.number) || nomor;
  const beda = bandingkan(d, h.dok);
  await ubah({ status: "dibuat", nomor, accurate_id: h.id, hasil: { beda } });
  return { ok: true, jenis: d.jenis, nomor, beda, cetak: d.jenis === "ro" && !d.as_draft && teks(h.dok?.approvalStatus) !== "DRAFT" };
}

/** Antrean PDF / cetak kertas untuk PC kantor. Hanya QUO dan RO yang punya formulir. */
export async function antreCetak(userId: string, nomor: string, kertas: boolean) {
  const { data } = await createAdminClient().from("ai_cetak").insert({ user_id: userId, nomor, kertas }).select("id").single();
  return (data?.id as string | undefined) ?? null;
}
