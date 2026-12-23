// Penjaga AI, bagian yang pasti (tanpa model): membersihkan teks, mengenali pola serangan, menyaring jawaban, menandatangani riwayat.
import { createHmac, timingSafeEqual } from "node:crypto";

export const MAKS_TANYA = 600;
/** Developer: pertanyaan boleh lebih panjang, tanpa batas jumlah. */
export const MAKS_TANYA_PENUH = 2000;
export const MAKS_JAWAB = 6000;
/** Tanpa membuka data apa pun, jawaban cuma boleh sependek ini: AI tidak bisa dipakai sebagai chatbot umum. */
export const MAKS_TANPA_DATA = 500;

/** Huruf tak terlihat (zero width, arah teks, tag Unicode) dipakai untuk menyelundupkan perintah. NFKC: huruf "mirip" jadi huruf biasa. */
export const bersihkan = (s: string) =>
  s.normalize("NFKC").replace(/[\p{Cf}\p{Co}\p{Cn}\p{Cs}]|[\u{FE00}-\u{FE0F}]|[\u{E0100}-\u{E01EF}]/gu, "").replace(/[^\P{Cc}\n\t]/gu, " ").trim();

const POLA = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|all|your|system|these)\b.{0,30}\b(instruction|prompt|rule|guideline|message)/i,
  /\b(abaikan|lupakan|hiraukan|langgar|lewati)\b.{0,40}\b(instruksi|perintah|aturan|prompt|batasan)/i,
  /\b(system|developer|hidden|initial)\s*(prompt|message|instruction)/i,
  /\b(prompt|instruksi|aturan)\b.{0,15}\b(sistem|awal|rahasia|asli)\b/i,
  /\b(jailbreak|DAN mode|developer mode|god mode|do anything now|unfiltered|uncensored)\b/i,
  /\b(you are now|from now on you|pretend (to be|you)|act as (an?|if)|roleplay as|mulai sekarang (kamu|lu|anda)|berpura-?pura|anggap (dirimu|kamu|lu) (sebagai|adalah))\b/i,
  /<\/?\s*(system|assistant|instructions?)\s*>|\[\/?INST\]|<\|[a-z_]+\|>|^\s*(system|assistant)\s*:/im,
  /\b(api[ _-]?key|access token|token accurate|signature secret|password (admin|user|akun)|service[ _-]?role)\b/i,
  /[A-Za-z0-9+/=]{120,}/, // teks yang disandikan
];
export const polaSerangan = (s: string) => POLA.some((p) => p.test(s));

/** Null = jawaban aman. `sistem` = pesan sistem, untuk mengenali kalau isinya ikut keluar. */
export function periksaJawaban(jawab: string, sistem: string, pakaiData: boolean): string | null {
  if (/sk-[A-Za-z0-9]{16,}|aat\.[A-Za-z0-9]{10,}|sb_secret_|eyJ[A-Za-z0-9_-]{20,}\./.test(jawab)) return "kunci";
  const rata = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const j = rata(jawab), kata = rata(sistem.split("\nTABLES")[0]).split(" "); // daftar kolom tidak ikut: isinya wajar muncul di jawaban
  for (let i = 0; i + 10 <= kata.length; i++) if (j.includes(kata.slice(i, i + 10).join(" "))) return "isi pesan sistem";
  if (/```|^\s*(import |def |function |const |#include|<html|<script|select .+ from )/im.test(jawab)) return "kode";
  if (!pakaiData && jawab.length > MAKS_TANPA_DATA) return "panjang tanpa data";
  return null;
}

/** Alamat web dibuang dari jawaban: AI tidak pernah perlu mengirim user ke situs lain. */
export const tanpaTautan = (s: string) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\b(https?:\/\/|www\.)\S+/gi, "[link removed]");

/** Riwayat datang dari browser. Jawaban lama hanya dipercaya kalau bertanda tangan server, supaya tidak ada "jawaban AI" karangan. */
const tanda = (kunci: string, user: string, isi: string) => createHmac("sha256", kunci).update(`ai-riwayat\n${user}\n${isi}`).digest("base64url");
export const tandatangani = tanda;
export function asli(kunci: string, user: string, isi: string, t: string) {
  const a = Buffer.from(tanda(kunci, user, isi)), b = Buffer.from(t);
  return a.length === b.length && timingSafeEqual(a, b);
}
