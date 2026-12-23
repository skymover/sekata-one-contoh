import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { bolehHub, isHubEnabled } from "./hub";
import { createClient } from "./supabase/server";
import { canEditProject, canReadPipeline, canSeeLaporan, canUsePipeline } from "./roles";
import type { Profile } from "./types";

/** User yang sedang login (sekali per request). Redirect ke /login kalau belum. */
export const getCurrentUser = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, teams, must_set_password")
    .eq("id", userId)
    .single();
  if (!profile) redirect("/login");
  if (profile.must_set_password) redirect("/buat-password");

  return profile as Profile;
});

/** Untuk Server Action Hub: selama Hub mati, hanya akun bertanda hub. proxy.ts menutup halamannya, tetapi Server Action bisa dipanggil dari alamat mana pun. */
export const getHubUser = cache(async (): Promise<Profile> => {
  const user = await getCurrentUser();
  if (!isHubEnabled() && !bolehHub((await (await createClient()).auth.getClaims()).data?.claims)) redirect("/");
  return user;
});

export async function requireAdmin(): Promise<Profile> {
  const user = await getCurrentUser();
  if (user.role !== "admin") redirect("/");
  return user;
}

/** Sales atau superuser: boleh buat/ubah data project. */
export async function requireProjectEditor(): Promise<Profile> {
  const user = await getHubUser();
  if (!canEditProject(user)) redirect("/");
  return user;
}

/** Sales atau superuser: boleh pakai modul pipeline (tempel chat WA). */
export async function requirePipelineUser(): Promise<Profile> {
  const user = await getHubUser();
  if (!canUsePipeline(user)) redirect("/");
  return user;
}

/** Superuser, sales, boss, atau FAP: boleh membaca daftar & detail pipeline (FAP terbatas Diproses). */
export async function requirePipelineReader(): Promise<Profile> {
  const user = await getHubUser();
  if (!canReadPipeline(user)) redirect("/");
  return user;
}

/** Superuser, sales, atau boss: boleh melihat halaman laporan pipeline. */
export async function requireLaporanUser(): Promise<Profile> {
  const user = await getHubUser();
  if (!canSeeLaporan(user)) redirect("/");
  return user;
}
