import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { bolehHub, isHubEnabled } from "@/lib/hub";
import { SESI_COOKIE, sesiAktif, sesiCookie } from "@/lib/sesi";

// /api/cron/ dilindungi CRON_SECRET di route-nya sendiri (Vercel cron tidak membawa sesi login).
const PUBLIC_PATHS = ["/login", "/mulai", "/k/", "/api/mcp", "/api/cron/"];
// Yang tetap terbuka saat Hub dimatikan. /k/ = link katalog yang sudah dikirim ke klien.
const WITHOUT_HUB = ["/login", "/mulai", "/buat-password", "/admin/users", "/admin/aktivitas", "/admin/ai", "/api/sesi", "/analisis", "/operasional", "/keluar", "/k/", "/api/cron/"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Refresh sesi sebelum halaman dirender.
  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC_PATHS.some((p) =>
    request.nextUrl.pathname.startsWith(p),
  );

  const path = request.nextUrl.pathname;
  const isApi = path.startsWith("/analisis/api/") || path.startsWith("/api/sesi");

  // Sesi yang tidak dipakai (web ditutup, laptop ditinggal) berakhir sendiri.
  if (data?.claims && !isPublic) {
    const sesi = sesiAktif(request.cookies.get(SESI_COOKIE)?.value, Date.now());
    if (!sesi) {
      await supabase.auth.signOut({ scope: "local" });
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("next", request.method === "GET" && !isApi ? path : "/");
      url.searchParams.set("habis", "1");
      const out = isApi ? NextResponse.json({ message: "Session ended. Log in again." }, { status: 401 }) : NextResponse.redirect(url, 303);
      response.cookies.getAll().forEach((c) => out.cookies.set(c));
      out.cookies.delete(SESI_COOKIE);
      return out;
    }
    // Penyegaran data di latar dan cek "sesi masih ada?" (GET /api/sesi) tidak dihitung sebagai aktivitas user.
    if (!path.startsWith("/analisis/api/") && !(path === "/api/sesi" && request.method === "GET")) {
      const c = sesiCookie(sesi.logId, Date.now(), sesi.simpan);
      response.cookies.set(c.name, c.value, c.options);
    }
  }
  // Masih masuk tapi membuka alamat /login (riwayat browser, bookmark): langsung ke halamannya, jangan minta login lagi.
  if (data?.claims && path === "/login" && request.method === "GET" && sesiAktif(request.cookies.get(SESI_COOKIE)?.value, Date.now())) {
    const next = request.nextUrl.searchParams.get("next") ?? "/";
    const url = request.nextUrl.clone();
    url.pathname = /^\/[a-z0-9/_-]*$/i.test(next) && !next.startsWith("//") && !next.startsWith("/login") ? next : "/";
    url.search = "";
    const out = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => out.cookies.set(c));
    return out;
  }
  if (!data?.claims && isApi) return NextResponse.json({ message: "Session ended. Log in again." }, { status: 401 });

  // "/" tetap ke Analisis dan token MCP tetap mati; akun bertanda hub membuka Hub lewat /hub.
  const hub = isHubEnabled() || (bolehHub(data?.claims) && path !== "/" && !path.startsWith("/api/"));
  if (!hub && !WITHOUT_HUB.some((p) => request.nextUrl.pathname.startsWith(p))) {
    if (request.nextUrl.pathname.startsWith("/api/") || request.method !== "GET") {
      return new NextResponse(null, { status: 404 });
    }
    const url = request.nextUrl.clone();
    url.pathname = data?.claims ? "/analisis" : "/login";
    url.search = data?.claims ? "" : "?next=/analisis";
    const redirect = NextResponse.redirect(url);
    // Sesi yang baru di-refresh harus ikut terkirim, kalau tidak user ter-logout.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    // manifest, service worker, dan halaman offline harus bisa diambil tanpa login (iOS ambil manifest tanpa cookie).
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};
