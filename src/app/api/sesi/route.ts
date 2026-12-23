import { sentuhSesi } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";

/** Cek apakah sesi masih ada, tanpa memperpanjangnya (proxy menjawab 401 kalau sudah habis). Dipakai tab yang lama didiamkan. */
export async function GET() {
  const { data } = await (await createClient()).auth.getClaims();
  return new Response(null, { status: data?.claims?.sub ? 204 : 401 });
}

/** Tanda "masih dipakai" dari browser. Proxy yang memperpanjang cookie-nya; di sini hanya jam terakhir di log. */
export async function POST() {
  const { data } = await (await createClient()).auth.getClaims();
  if (!data?.claims?.sub) return new Response(null, { status: 401 });
  await sentuhSesi(data.claims.sub);
  return new Response(null, { status: 204 });
}
