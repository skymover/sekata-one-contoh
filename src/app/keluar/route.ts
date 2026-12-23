import { NextResponse } from "next/server";
import { akhiriSesi } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";

/** Tombol Keluar di halaman Analisis (HTML biasa, jadi tidak bisa memakai server action). */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) await akhiriSesi(data.claims.sub);
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url), 303);
}
