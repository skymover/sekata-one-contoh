// Event push notifikasi + siapa yang boleh/otomatis menerima. Murni (tanpa server), dites di push-events.test.ts.
import { canReviewSurvey, hasTeam, isReadOnly, isSuperuser, type Access } from "./roles.ts";

export type PushEvent = "survey_baru" | "flag" | "update_status" | "project_idle";

/** Project tanpa update apa pun selama ini (hari) dikirimi pengingat. Papan /status menandai sejak 3 hari. */
export const IDLE_NOTIFY_DAYS = 5;

export const PUSH_EVENTS: { key: PushEvent; label: string; desc: string }[] = [
  { key: "survey_baru", label: "Survey baru", desc: "SPV/sales menyimpan survey lapangan baru" },
  { key: "flag", label: "Isian saya di-flag", desc: "foto atau update kamu perlu diperbaiki" },
  { key: "update_status", label: "Update project", desc: "setiap update tahap, catatan, barang, atau tagihan" },
  {
    key: "project_idle",
    label: `Project diam ${IDLE_NOTIFY_DAYS} hari`,
    desc: `project belum selesai tanpa update ${IDLE_NOTIFY_DAYS} hari (dicek tiap pagi)`,
  },
];

export type NotifPrefs = Partial<Record<PushEvent, boolean | null>>;

/** Event yang relevan untuk akun ini (yang lain tidak ditampilkan dan tidak pernah dikirim). */
export function eventAvailable(u: Access, e: PushEvent): boolean {
  switch (e) {
    case "survey_baru":
      return canReviewSurvey(u) || hasTeam(u, "boss");
    case "flag":
      return !isReadOnly(u); // akun Bos tidak mengisi apa pun, jadi tidak pernah di-flag
    case "update_status":
      return true;
    case "project_idle":
      return hasTeam(u, "sales") || hasTeam(u, "boss");
  }
}

/** Default kalau orangnya belum memilih: update tiap project hanya otomatis untuk superuser/sales/bos (SPV bisa nyalakan sendiri). */
export function eventDefault(u: Access, e: PushEvent): boolean {
  if (e === "update_status") return isSuperuser(u) || hasTeam(u, "sales") || hasTeam(u, "boss");
  return true;
}

export function wantsEvent(u: Access, prefs: NotifPrefs | null | undefined, e: PushEvent): boolean {
  if (!eventAvailable(u, e)) return false;
  const v = prefs?.[e];
  return typeof v === "boolean" ? v : eventDefault(u, e);
}

/** Hari diam (dibulatkan ke bawah) dari aktivitas terakhir. */
export function idleDays(lastActivityMs: number, nowMs: number): number {
  return Math.floor((nowMs - lastActivityMs) / 86_400_000);
}

/** Potong teks untuk badan notifikasi (Android menampilkan ±2 baris). */
export function clip(text: string | null | undefined, max = 120): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
