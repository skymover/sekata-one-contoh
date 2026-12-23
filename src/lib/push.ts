import "server-only";
import webpush from "web-push";
import { wantsEvent, type NotifPrefs, type PushEvent } from "./push-events";
import type { Access } from "./roles";
import { createAdminClient } from "./supabase/admin";

export type PushPayload = {
  title: string;
  body: string;
  /** Halaman yang dibuka saat notifikasi diketuk (path dalam app). */
  url: string;
  /** Notifikasi dengan tag sama menggantikan yang lama (mis. satu project = satu notifikasi). */
  tag?: string;
};

let configured: boolean | null = null;
function configure(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    console.warn("[push] VAPID key belum diset; notifikasi tidak dikirim.");
    return (configured = false);
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://webapp-sekata.vercel.app", pub, priv);
  return (configured = true);
}

export function pushConfigured(): boolean {
  return configure();
}

type Target = { only?: string[]; exclude?: string[] };

/**
 * Kirim satu event ke semua orang yang memilih (atau default) menerimanya, ke semua perangkatnya.
 * `only` = penerima tertentu saja (mis. orang yang di-flag), `exclude` = jangan kirim ke dia (mis. pengirim update).
 * Tidak pernah melempar error: notifikasi gagal tidak boleh menggagalkan aksi utama.
 */
export async function sendPush(event: PushEvent, payload: PushPayload, target: Target = {}): Promise<number> {
  try {
    if (!configure()) return 0;
    const db = createAdminClient();
    let profilesQ = db.from("profiles").select("id, role, teams");
    if (target.only) {
      if (target.only.length === 0) return 0;
      profilesQ = profilesQ.in("id", target.only);
    }
    const [{ data: profiles }, { data: prefs }, { data: subs }] = await Promise.all([
      profilesQ,
      db.from("notif_prefs").select("profile_id, survey_baru, flag, update_status, project_idle"),
      db.from("push_subscriptions").select("id, profile_id, endpoint, p256dh, auth"),
    ]);
    const prefBy = new Map((prefs ?? []).map((p) => [p.profile_id as string, p as NotifPrefs]));
    const exclude = new Set(target.exclude ?? []);
    const recipients = new Set(
      ((profiles ?? []) as (Access & { id: string })[])
        .filter((p) => !exclude.has(p.id) && wantsEvent(p, prefBy.get(p.id), event))
        .map((p) => p.id),
    );
    const mine = (subs ?? []).filter((s) => recipients.has(s.profile_id));
    if (mine.length === 0) return 0;
    return await deliver(mine, payload);
  } catch (e) {
    console.error("[push] gagal kirim", event, e);
    return 0;
  }
}

type SubRow = { id: string; endpoint: string; p256dh: string; auth: string };

/** Kirim ke langganan tertentu; langganan yang sudah mati (404/410) dihapus. */
export async function deliver(subs: SubRow[], payload: PushPayload): Promise<number> {
  if (!configure() || subs.length === 0) return 0;
  const db = createAdminClient();
  const body = JSON.stringify(payload);
  const dead: string[] = [];
  const ok: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
          TTL: 60 * 60 * 24,
          urgency: "normal",
          ...(payload.tag ? { topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined } : {}),
        });
        ok.push(s.id);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(s.id);
        else console.error("[push] kirim gagal", code, (e as Error).message);
      }
    }),
  );
  if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);
  if (ok.length) await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).in("id", ok);
  return ok.length;
}
