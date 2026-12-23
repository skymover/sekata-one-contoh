import { gunzipSync, gzipSync } from "node:zlib";
import { cacheLife } from "next/cache";
import { NextResponse } from "next/server";
import { canSeeAnalisis, canSeeOperasional } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  // Berisi nama klien dan nilai penjualan: jangan disimpan browser/CDN, jangan diindeks, jangan ditempel di situs lain.
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
};

const message = (title: string, text: string, status: number) =>
  new NextResponse(
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#f7f5f1;color:#3a3a3c;font:16px/1.5 Lato,system-ui,sans-serif}main{max-width:24rem;padding:24px;text-align:center}h1{font-size:20px}button{min-height:44px;padding:0 20px;border:0;border-radius:8px;background:#3a3a3c;color:#fff;font:inherit;cursor:pointer}</style>
</head><body><main><h1>${title}</h1><p>${text}</p><form method="post" action="/keluar"><button>Keluar</button></form></main></body></html>`,
    { status, headers: HEADERS },
  );

type Klien = Awaited<ReturnType<typeof createClient>>;
async function unduh(klien: Klien | ReturnType<typeof createAdminClient>, nama: string) {
  const { data, error } = await klien.storage.from("analisis").download(nama);
  if (error || !data) throw new Error(error?.message ?? "file kosong");
  return Buffer.from(await data.arrayBuffer());
}

/** Isi halaman per versi file (etag), disimpan di cache server supaya Supabase tidak mengirim file yang sama berulang kali.
 *  Hanya dipanggil sesudah hak user dan akses filenya diperiksa di GET. File baru = etag baru = diunduh ulang.
 *  Disimpan sebagai teks base64: byte mentah (Uint8Array) rusak di cache Vercel dan halaman jadi 503 (23 Des 2026). */
async function isiHalaman(nama: string, etag: string) {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 7 * 86_400, expire: 30 * 86_400 });
  return { etag, gz: gzipSync(await unduh(createAdminClient(), nama), { level: 9 }).toString("base64") };
}

/** Halaman Analisis Penjualan: dibaca dari bucket privat memakai sesi user, jadi RLS ikut memeriksa haknya. */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.redirect(new URL("/login?next=/analisis", request.url));

  const { data: profile } = await supabase.from("profiles").select("role, teams, must_set_password").eq("id", userId).single();
  if (profile?.must_set_password) return NextResponse.redirect(new URL("/buat-password", request.url));
  if (profile && !canSeeAnalisis(profile) && canSeeOperasional(profile)) return NextResponse.redirect(new URL("/operasional", request.url));
  if (!profile || !canSeeAnalisis(profile)) {
    return message("Belum punya akses", "Akun ini belum diberi akses ke Analisis Penjualan.", 403);
  }

  // Info file (~0,3 KB) dibaca memakai sesi user: RLS tetap memeriksa haknya di setiap pembukaan.
  const nama = process.env.ANALISIS_FILE || "index.html";
  const { data: info, error } = await supabase.storage.from("analisis").info(nama);
  let isi: Buffer | null = null;
  if (!error && info?.etag) {
    isi = await isiHalaman(nama, info.etag)
      .then((x) => gunzipSync(Buffer.from(x.gz, "base64")))
      .catch((e: Error) => {
        console.error("analisis: cache gagal, unduh langsung", e.message);
        return unduh(supabase, nama).catch((e2: Error) => (console.error("analisis: unduh gagal", e2.message), null));
      });
  }
  if (!isi) {
    if (error) console.error("analisis: info file gagal dibaca", error.message);
    return message("Halaman belum tersedia", "Data Analisis gagal dibuka. Coba lagi sebentar.", 503);
  }
  return new NextResponse(new Uint8Array(isi), { headers: HEADERS });
}
