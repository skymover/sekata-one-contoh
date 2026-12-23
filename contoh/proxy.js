// Berjalan di Vercel sebelum halaman dibuka: menutup web contoh sesudah tanggalnya, dan menguncinya selama KUNCI_PRATINJAU terisi.
import { TUTUP } from "./tutup.mjs";
const pesan = (isi, status) => new Response(`<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sekata One</title><body style="font:18px/1.5 sans-serif;max-width:32rem;margin:20vh auto;padding:0 1.5rem;color:#3a3a3c"><p>${isi}</p>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

export default function proxy(request) {
  if (Date.now() >= Date.parse(`${TUTUP}T00:00:00+07:00`)) return pesan("Masa uji coba sudah selesai. Terima kasih sudah mencoba.", 410);
  const kunci = process.env.KUNCI_PRATINJAU;
  if (!kunci) return;
  const u = new URL(request.url);
  if (u.searchParams.get("kunci") === kunci) return new Response(null, { status: 302, headers: { Location: "/", "Cache-Control": "no-store", "Set-Cookie": `kunci=${kunci}; Path=/; Max-Age=1209600; HttpOnly; Secure; SameSite=Lax` } });
  if (!(request.headers.get("cookie") || "").split(/;\s*/).includes(`kunci=${kunci}`)) return pesan("Web contoh ini belum dibuka.", 403);
}
