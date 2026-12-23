"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { getHubUser, requireAdmin } from "@/lib/auth";
import { isSuperuser } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { notifyFlag } from "@/lib/push-notify";

/** Superuser menandai update/foto yang salah; pengisinya yang diminta memperbaiki. */
export async function flagItem(targetType: "update" | "photo", targetId: string, reason: string) {
  const user = await requireAdmin();
  if (!reason.trim()) return { error: "Tulis alasannya." };
  const supabase = await createClient();
  const { data: target } = await (targetType === "update"
    ? supabase.from("status_updates").select("project_id, author:created_by").eq("id", targetId).single()
    : supabase.from("photos").select("project_id, author:uploaded_by").eq("id", targetId).single());
  if (!target) return { error: "Isian tidak ditemukan." };
  const { error } = await supabase.from("flags").insert({
    project_id: target.project_id,
    target_type: targetType,
    target_id: targetId,
    reason: reason.trim(),
    assignee: target.author,
    created_by: user.id,
  });
  if (error) return { error: error.message };
  const flagged = { projectId: target.project_id as string, assignee: target.author as string | null };
  after(() => notifyFlag({ ...flagged, targetType, reason: reason.trim(), by: user.id }));
  refresh();
  return {};
}

/** Pengisi (atau superuser) menandai flag sudah diperbaiki. */
export async function resolveFlag(flagId: string) {
  const user = await getHubUser();
  // Admin client + cek di sini: lewat RLS, penerima flag bisa ikut mengubah alasan/target flag-nya.
  const db = createAdminClient();
  const { data: flag } = await db.from("flags").select("assignee").eq("id", flagId).single();
  if (!flag || (flag.assignee !== user.id && !isSuperuser(user))) return;
  await db.from("flags").update({ resolved_at: new Date().toISOString() }).eq("id", flagId);
  refresh();
}
