import "server-only";
import { NextResponse } from "next/server";
import { bolehHub, isHubEnabled } from "./hub";
import { type Team, canSeeAnalisis } from "./roles";
import { createClient } from "./supabase/server";

export const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export const gagal = (message: string, status: number) => json({ message }, status);

/** Pemeriksaan bersama untuk /analisis/api/*: login, hak developer, dan (untuk POST) berasal dari halaman kita sendiri. */
export async function izinAnalisis(request: Request) {
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (!origin || new URL(origin).host !== request.headers.get("host")) return { tolak: gagal("Origin not allowed.", 403) };
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { tolak: gagal("Session ended. Log in again.", 401) };
  const { data: p } = await supabase.from("profiles").select("role, teams, must_set_password").eq("id", userId).single();
  if (!p || p.must_set_password || !canSeeAnalisis(p)) return { tolak: gagal("No access.", 403) };
  return { supabase, userId, teams: p.teams as Team[], demo: data.claims.app_metadata?.demo === true, hub: isHubEnabled() || bolehHub(data.claims) };
}
