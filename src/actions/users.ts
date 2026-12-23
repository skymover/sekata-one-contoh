"use server";

import { randomInt } from "node:crypto";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEAMS, type Team } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "./auth";

/** Password awal acak per akun, tampil sekali di layar superuser. must_set_password memaksa menggantinya saat login pertama.
 *  8 huruf: lebih pendek dari batas password baru (10), jadi tidak bisa dipakai lagi. Tanpa huruf yang mirip (0/O, 1/l/I). */
const HURUF = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const passwordAwal = () => Array.from({ length: 8 }, () => HURUF[randomInt(HURUF.length)]).join("");

const teamsFrom = (values: unknown[]) =>
  values.map(String).filter((t): t is Team => TEAMS.some((x) => x.key === t));

/** Link sekali pakai untuk membuat password. Berlaku 24 jam (mailer_otp_exp di Supabase). */
async function setupLink(email: string) {
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "recovery", email });
  if (error) return { error: error.message };
  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  return { link: `${origin}/mulai?token=${data.properties.hashed_token}` };
}

/** Buat link baru untuk akun yang sudah ada (belum sempat dipakai, atau lupa password). */
export async function makeSetupLink(userId: string): Promise<{ link?: string; error?: string }> {
  const me = await requireAdmin();
  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("teams").eq("id", userId).single();
  if (!target) return { error: "Akun tidak ditemukan." };
  // Link = kunci masuk. Superuser biasa tidak boleh membuat kunci ke akun developer.
  if (target.teams.includes("developer") && !me.teams.includes("developer")) return { error: "Khusus developer." };
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user.email) return { error: "Akun tidak punya email." };
  const { error: flagErr } = await admin.from("profiles").update({ must_set_password: true }).eq("id", userId);
  if (flagErr) return { error: flagErr.message };
  return setupLink(data.user.email);
}

export async function createUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const email = String(formData.get("email") ?? "").trim();
  const fullName = String(formData.get("full_name") ?? "").trim();
  // Superuser cukup satu; akun baru selalu user biasa dengan tim.
  const teams = teamsFrom(formData.getAll("teams")).filter(
    // Insert di bawah memakai service role (melewati trigger guard_developer_team), jadi dicek di sini.
    (t) => t !== "developer" || me.teams.includes("developer"),
  );

  if (!email) return { error: "Email wajib diisi." };
  if (teams.length === 0) return { error: "Pilih minimal satu tim." };

  const admin = createAdminClient();
  const awal = passwordAwal();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: awal,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) return { error: error.message };
  // Trigger handle_new_user tidak membaca role/tim dari metadata (bisa diisi sendiri saat signup),
  // jadi tim diset di sini lewat admin client.
  const { error: teamErr } = await admin.from("profiles").update({ teams }).eq("id", data.user.id);
  if (teamErr) return { error: `Akun dibuat, tapi tim gagal diset: ${teamErr.message}` };

  refresh();
  return { ok: `Akun ${email} dibuat. Password awal: ${awal} (catat sekarang, tidak ditampilkan lagi). Wajib diganti saat login pertama.` };
}

/** Ubah tim seorang user (superuser saja). */
export async function setUserTeams(userId: string, teams: string[]) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("profiles").update({ teams: teamsFrom(teams) }).eq("id", userId);
  refresh();
}
