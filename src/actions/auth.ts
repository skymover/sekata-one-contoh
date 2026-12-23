"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { akhiriSesi, mulaiSesi } from "@/lib/log";
import { halamanAwal } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string; email?: string; simpan?: boolean } | undefined;

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/") || "/";
  const simpan = formData.get("simpan") === "on";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Email atau password salah.", email, simpan };
  await mulaiSesi(data.user.id, simpan);

  const { data: profile } = await supabase.from("profiles").select("must_set_password, teams").eq("id", data.user.id).single();
  if (profile?.must_set_password) redirect("/buat-password");

  // Hanya path di app ini: "//host" dan "/\host" dianggap URL domain lain oleh browser.
  const internal = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\");
  redirect(internal && next !== "/" && next !== "/analisis" ? next : profile ? halamanAwal(profile) : "/");
}

export async function signOut() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) await akhiriSesi(data.claims.sub);
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Password minimal 8 karakter." };
  if (password !== confirm) return { error: "Konfirmasi password tidak sama." };

  const supabase = await createClient();
  if ((await supabase.auth.getClaims()).data?.claims?.app_metadata?.demo) return { error: "Akun demo dipakai bersama, passwordnya diganti lewat admin." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { ok: "Password diganti." };
}

export async function updateName(_prev: FormState, formData: FormData): Promise<FormState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  if (!fullName) return { error: "Nama wajib diisi." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { error } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", userId);
  if (error) return { error: error.message };
  refresh();
  return { ok: "Nama disimpan." };
}
