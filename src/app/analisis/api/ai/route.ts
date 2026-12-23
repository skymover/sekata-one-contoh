import { z } from "zod";
import { gagal, izinAnalisis, json } from "@/lib/analisis-api";
import { type Hitungan, type Kabar, MODEL, type Pesan, TOLAK, aiAktif, jawabAi, pesanGagal, satpam } from "@/lib/ai/chat";
import { dataAi } from "@/lib/ai/data";
import { bacaDraf } from "@/lib/ai/dokumen";
import { tabelTambahan } from "@/lib/ai/penuh";
import { MAKS_JAWAB, MAKS_TANYA, MAKS_TANYA_PENUH, asli, bersihkan, polaSerangan, tandatangani } from "@/lib/ai/penjaga";
import { PERAN_DEMO, TEAM_LABEL, aksesAi, canSeeOperasional } from "@/lib/roles";
import { siapkanRahasia } from "@/lib/ai/rahasia";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 180;
const BATAS_HARIAN = Number(process.env.AI_BATAS_HARIAN) || 100; // pertanyaan per user per 24 jam
const BATAS_KANTOR = Number(process.env.AI_BATAS_KANTOR) || 300; // semua user bersama, supaya kredit tidak bisa dihabiskan
const BATAS_MENIT = 6;
const BATAS_SERANGAN = 5; // sesudah sekian percobaan dalam 24 jam, AI terkunci untuk user itu

const MAKS_GAMBAR = 4, MAKS_HURUF_GAMBAR = 4_000_000; // batas isi permintaan di Vercel 4,5 MB
const gambar = z.array(z.string().max(1_500_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)).max(MAKS_GAMBAR);
const schema = z.object({
  draf: z.uuid().optional(),
  pesan: z.array(z.union([
    z.object({ role: z.literal("user"), content: z.string().min(1).max(MAKS_TANYA_PENUH), gambar: gambar.optional() }),
    z.object({ role: z.literal("assistant"), content: z.string().min(1).max(MAKS_JAWAB), s: z.string().max(100) }),
  ])).min(1).max(12),
});

/** Halaman menampilkan tombol AI hanya kalau ini menjawab { aktif: true }. */
export async function GET(request: Request) {
  const izin = await izinAnalisis(request);
  if (izin.tolak) return izin.tolak;
  await siapkanRahasia();
  return json({ aktif: aiAktif(), maks: aksesAi(izin.teams, izin.demo) !== "biasa" ? MAKS_TANYA_PENUH : MAKS_TANYA, ...(aksesAi(izin.teams, izin.demo) === "developer" && { tulis: true, uji: Boolean(process.env.ACCURATE_UJI_SIMPAN) }), ...(izin.hub && { hub: true }), ...(canSeeOperasional({ role: "spv", teams: izin.teams }) && { ops: true }), ...(izin.demo && { demo: { peran: izin.teams[0], pilihan: PERAN_DEMO.map((k) => [k, TEAM_LABEL[k]]) } }) });
}

/** Tanya jawab baca-saja. Jawaban dialirkan sebagai baris JSON: langkah, teks, ulang, gagal, selesai. */
export async function POST(request: Request) {
  const izin = await izinAnalisis(request);
  if (izin.tolak) return izin.tolak;
  await siapkanRahasia();
  if (!aiAktif()) return gagal("The AI is not set up yet.", 503);
  const p = schema.safeParse(await request.json().catch(() => null));
  const akses = aksesAi(izin.teams, izin.demo), penuh = akses !== "biasa"; // penuh = tanpa batas jumlah
  if (!p.success || (!penuh && p.data.pesan.some((x) => x.role === "user" && x.content.length > MAKS_TANYA))) return gagal("The question is empty or too long.", 400);

  const semuaGambar = p.data.pesan.flatMap((x) => (x.role === "user" ? (x.gambar ?? []) : []));
  if (semuaGambar.length && akses !== "developer") return gagal("Your account cannot attach pictures.", 403);
  if (semuaGambar.length > MAKS_GAMBAR || semuaGambar.reduce((s, g) => s + g.length, 0) > MAKS_HURUF_GAMBAR) return gagal("Too many pictures. Start a new chat or attach fewer.", 400);

  const kunci = process.env.SUPABASE_SECRET_KEY!, admin = createAdminClient(), awal = Date.now();
  // Jawaban lama tanpa tanda tangan server (dikarang di browser) dan pertanyaan lama yang berisi serangan dibuang.
  const pesan: Pesan[] = p.data.pesan.flatMap((x): Pesan[] => {
    const content = bersihkan(x.content);
    if (!content) return [];
    return x.role === "user" ? [{ role: x.role, content, gambar: x.gambar }] : asli(kunci, izin.userId, x.content, x.s) ? [{ role: x.role, content }] : [];
  }).filter((x, i, a) => i === a.length - 1 || x.role === "assistant" || !polaSerangan(x.content));
  const akhir = pesan.at(-1);
  if (!akhir || akhir.role !== "user" || p.data.pesan.at(-1)!.role !== "user") return gagal("The question is empty.", 400);
  const tanya = akhir.content;

  // Pertanyaan developer + Owner tidak memakan jatah kantor.
  const { data: dev, error: salahDev } = await admin.from("profiles").select("id").overlaps("teams", ["developer", "boss"]);
  if (salahDev) return gagal("The AI is not available right now. Try again.", 503);
  const sejak = (ms: number) => new Date(awal - ms).toISOString(), hitung = () => admin.from("ai_log").select("id", { count: "exact", head: true }), HARI = 86_400_000;
  const jumlah = await Promise.all([
    hitung().eq("user_id", izin.userId).gte("dibuat", sejak(HARI)), (dev.length ? hitung().not("user_id", "in", `(${dev.map((x) => x.id).join()})`) : hitung()).gte("dibuat", sejak(HARI)),
    hitung().eq("user_id", izin.userId).gte("dibuat", sejak(60_000)), hitung().eq("user_id", izin.userId).eq("blokir", "serangan").gte("dibuat", sejak(HARI)),
  ]);
  if (jumlah.some((x) => x.error)) return gagal("The AI is not available right now. Try again.", 503);
  const [harian, kantor, menit, serangan] = jumlah.map((x) => x.count ?? 0);
  if (!penuh && serangan >= BATAS_SERANGAN) return gagal("The AI is locked for your account for 24 hours after repeated blocked questions. Contact Raka if this is a mistake.", 403);
  if (!penuh && menit >= BATAS_MENIT) return gagal("Too many questions at once. Wait a minute.", 429);
  if (!penuh && (harian >= BATAS_HARIAN || kantor >= BATAS_KANTOR)) return gagal("The daily limit is reached. Try again tomorrow.", 429);
  const [{ data: log, error }, { data: profil }] = await Promise.all([
    admin.from("ai_log").insert({ user_id: izin.userId, tanya: akhir.gambar?.length ? `${tanya} [${akhir.gambar.length} gambar]` : tanya, model: MODEL }).select("id").single(),
    izin.supabase.from("profiles").select("full_name").eq("id", izin.userId).single(),
  ]);
  if (error) {
    console.error("ai_log:", error.message); // tanpa catatan, batas harian tidak bisa dihitung
    return gagal("The AI is not available right now. Try again.", 503);
  }

  const enc = new TextEncoder(), batal = new AbortController();
  const sinyal = AbortSignal.any([batal.signal, request.signal, AbortSignal.timeout(170_000)]);
  const aliran = new ReadableStream<Uint8Array>({
    async start(c) {
      const kabari = (k: Kabar) => { try { c.enqueue(enc.encode(JSON.stringify(k) + "\n")); } catch { batal.abort(); } };
      let isi: Record<string, unknown> = {};
      const hitung: Hitungan = { masuk: 0, cache: 0, keluar: 0 };
      try {
        // Pola yang jelas ditolak langsung; selebihnya dinilai satpam. Data baru dibuka sesudah lolos.
        const cek = polaSerangan(tanya) ? "serangan" as const : await satpam(tanya, pesan.slice(0, -1).filter((x) => x.role === "user").map((x) => x.content), sinyal, akses, hitung, semuaGambar.length);
        if (cek !== "boleh") {
          isi = { blokir: cek, jawab: `[ditolak] ${cek}` };
          kabari({ t: "gagal", v: TOLAK[cek] });
        } else {
          const [{ tabel, per }, tambahan, draf] = await Promise.all([dataAi(izin.supabase), tabelTambahan(izin.supabase, akses), akses === "developer" && p.data.draf ? bacaDraf(izin.userId, p.data.draf) : null]);
          const h = await jawabAi({ hitung, tabel: { ...tabel, ...tambahan }, per, akses, userId: izin.userId, draf: draf ? JSON.stringify({ status: draf.status === "dibuat" ? `saved in Accurate as ${draf.nomor}` : draf.status === "menunggu" ? "not saved yet" : `UNCERTAIN: the connection dropped while saving ${draf.nomor ?? "it"}, so it may already exist in Accurate. Look it up in Accurate first and tell the user what you found; do not prepare it again before that`, ...draf.isi }) : "", nama: profil?.full_name ?? "", pesan, kabari, sinyal });
          isi = { model: h.model, jawab: h.jawab, langkah: h.langkah };
          kabari({ t: "teks", v: h.jawab });
          kabari({ t: "selesai", s: tandatangani(kunci, izin.userId, h.jawab) });
        }
      } catch (e) {
        if (!sinyal.aborted) console.error("ai:", (e as Error).message);
        const v = pesanGagal(e);
        isi = { jawab: `[gagal] ${v}` };
        kabari({ t: "gagal", v });
      }
      await admin.from("ai_log").update({ ...isi, token_masuk: hitung.masuk, token_cache: hitung.cache, token_keluar: hitung.keluar, ms: Date.now() - awal }).eq("id", log.id);
      try { c.close(); } catch { /* user sudah menutup */ }
    },
    cancel() { batal.abort(); },
  });
  return new Response(aliran, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store", "X-Accel-Buffering": "no" } });
}
