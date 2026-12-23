"use server";

import { redirect } from "next/navigation";
import { mulaiSesi } from "@/lib/log";
import { halamanAwal } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "./auth";

/** Tukar link sekali pakai jadi sesi. Lewat tombol, supaya preview link di WhatsApp tidak menghabiskan tokennya. */
export async function startWithLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: token });
  if (error || !data.user) return { error: "Link ini sudah dipakai atau kedaluwarsa. Minta link baru ke admin." };
  await mulaiSesi(data.user.id);
  redirect("/buat-password");
}

export async function setFirstPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 10) return { error: "Password minimal 10 karakter." };
  if (password !== String(formData.get("confirm") ?? "")) return { error: "Kedua password tidak sama." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.code === "same_password" ? "Pakai password yang berbeda dari sebelumnya." : "Password gagal disimpan. Coba lagi." };
  }
  const { data: profile, error: flagErr } = await createAdminClient().from("profiles").update({ must_set_password: false }).eq("id", userId).select("teams").single();
  if (flagErr) return { error: "Password tersimpan, tapi akun gagal diaktifkan. Coba lagi dengan password lain." };
  redirect(halamanAwal(profile));
}
