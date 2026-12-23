"use server";

import { z } from "zod";
import { getHubUser } from "@/lib/auth";
import { deliver, pushConfigured } from "@/lib/push";
import { eventAvailable, type PushEvent } from "@/lib/push-events";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const subSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
  userAgent: z.string().max(300).optional(),
});

/** Simpan langganan push perangkat ini untuk user yang login (endpoint lama milik akun lain di HP yang sama dipindah). */
export async function savePushSubscription(input: unknown): Promise<{ error?: string }> {
  const user = await getHubUser();
  const parsed = subSchema.safeParse(input);
  if (!parsed.success) return { error: "Data langganan tidak valid." };
  const { endpoint, keys, userAgent } = parsed.data;
  const db = createAdminClient();
  await db.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await db.from("push_subscriptions").insert({
    profile_id: user.id,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    user_agent: userAgent ?? null,
  });
  return error ? { error: error.message } : {};
}

export async function removePushSubscription(endpoint: string): Promise<{ error?: string }> {
  await getHubUser();
  const supabase = await createClient(); // RLS: hanya baris milik sendiri yang terhapus
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return error ? { error: error.message } : {};
}

const EVENTS: PushEvent[] = ["survey_baru", "flag", "update_status", "project_idle"];

export async function saveNotifPref(event: PushEvent, value: boolean): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!EVENTS.includes(event) || !eventAvailable(user, event)) return { error: "Pilihan tidak tersedia." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notif_prefs")
    .upsert({ profile_id: user.id, [event]: value, updated_at: new Date().toISOString() }, { onConflict: "profile_id" });
  return error ? { error: error.message } : {};
}

/** Kirim notifikasi tes ke semua perangkat milik user ini. */
export async function sendTestPush(): Promise<{ sent?: number; error?: string }> {
  const user = await getHubUser();
  if (!pushConfigured()) return { error: "Server belum diatur untuk notifikasi (VAPID)." };
  const { data: subs } = await createAdminClient()
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("profile_id", user.id);
  if (!subs?.length) return { error: "Belum ada perangkat yang terdaftar." };
  const sent = await deliver(subs, {
    title: "Notifikasi Sekata One aktif",
    body: "Contoh: begini tampilannya kalau ada survey baru atau update project.",
    url: "/akun",
    tag: "tes",
  });
  return sent ? { sent } : { error: "Gagal mengirim. Coba matikan lalu nyalakan lagi notifikasi di HP ini." };
}
