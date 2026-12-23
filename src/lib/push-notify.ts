import "server-only";
import { BILLING_LABEL } from "./roles";
import { clip, IDLE_NOTIFY_DAYS, idleDays } from "./push-events";
import { sendPush } from "./push";
import { stageLabel } from "./stages";
import { createAdminClient } from "./supabase/admin";

async function nameOf(profileId: string): Promise<string> {
  const { data } = await createAdminClient().from("profiles").select("full_name").eq("id", profileId).single();
  return (data?.full_name as string | undefined)?.trim() || "Seseorang";
}

/** Survey lapangan baru disimpan. */
export async function notifySurveyBaru(surveyId: string, authorId: string) {
  const { data: s } = await createAdminClient()
    .from("surveys")
    .select("proyek, spv_nama, lokasi")
    .eq("id", surveyId)
    .single();
  if (!s) return;
  const who = (s.spv_nama as string)?.trim() || (await nameOf(authorId));
  await sendPush(
    "survey_baru",
    {
      title: `Survey baru: ${clip(s.proyek as string, 60)}`,
      body: [who, clip(s.lokasi as string | null, 80)].filter(Boolean).join(" · "),
      url: `/survey/${surveyId}`,
      tag: `survey-${surveyId}`,
    },
    { exclude: [authorId] },
  );
}

/** Foto/update di-flag: hanya ke orang yang diminta memperbaiki. */
export async function notifyFlag(input: {
  projectId: string;
  targetType: "update" | "photo";
  reason: string;
  assignee: string | null;
  by: string;
}) {
  if (!input.assignee || input.assignee === input.by) return;
  const { data: p } = await createAdminClient().from("projects").select("name").eq("id", input.projectId).single();
  await sendPush(
    "flag",
    {
      title: input.targetType === "photo" ? "Foto perlu diperbaiki" : "Update perlu diperbaiki",
      body: `${clip((p?.name as string) ?? "Project", 50)}: ${clip(input.reason, 100)}`,
      url: `/projects/${input.projectId}`,
      tag: `flag-${input.projectId}`,
    },
    { only: [input.assignee] },
  );
}

export type NewUpdate = {
  projectId: string;
  stage?: string | null;
  partial?: boolean;
  note?: string | null;
  billing?: string | null;
};

/** Update project masuk (form, upload foto, batch barang/tagihan). Batch > 1 project = satu notifikasi ringkas. */
export async function notifyUpdates(updates: NewUpdate[], authorId: string) {
  if (updates.length === 0) return;
  const who = await nameOf(authorId);
  const ids = [...new Set(updates.map((u) => u.projectId))];
  const { data: projects } = await createAdminClient().from("projects").select("id, name").in("id", ids);
  const nameBy = new Map((projects ?? []).map((p) => [p.id as string, p.name as string]));
  const what = (u: NewUpdate) =>
    u.stage
      ? stageLabel(u.stage, undefined, u.partial)
      : u.billing
        ? `Tagihan: ${BILLING_LABEL[u.billing] ?? u.billing}`
        : "Catatan";

  if (ids.length === 1) {
    const u = updates[updates.length - 1];
    const note = clip(u.note, 90);
    await sendPush(
      "update_status",
      {
        title: clip(nameBy.get(u.projectId) ?? "Update project", 60),
        body: `${who}: ${what(u)}${note ? ` · ${note}` : ""}`,
        url: `/projects/${u.projectId}`,
        tag: `project-${u.projectId}`,
      },
      { exclude: [authorId] },
    );
    return;
  }
  const names = ids.map((id) => nameBy.get(id) ?? "?");
  await sendPush(
    "update_status",
    {
      title: `${ids.length} project di-update`,
      body: `${who}: ${what(updates[0])} · ${clip(names.join(", "), 90)}`,
      url: "/status",
      tag: "batch-update",
    },
    { exclude: [authorId] },
  );
}

/**
 * Cron harian: project belum selesai yang tidak di-update >= IDLE_NOTIFY_DAYS hari.
 * Satu notifikasi per periode diam (push_idle_log), jadi tidak diulang tiap hari selama tetap diam.
 */
export async function notifyIdleProjects(nowMs = Date.now()): Promise<{ idle: number; sent: number }> {
  const db = createAdminClient();
  const { data: projects } = await db.from("projects").select("id, name, status, stage, created_at").neq("status", "done");
  if (!projects?.length) return { idle: 0, sent: 0 };
  const { data: last } = await db.rpc("project_last_activity");
  const lastBy = new Map(((last ?? []) as { project_id: string; last_at: string }[]).map((r) => [r.project_id, r.last_at]));

  const idle = projects
    .map((p) => {
      const lastAt = lastBy.get(p.id as string) ?? (p.created_at as string);
      return { ...p, lastAt, days: idleDays(Date.parse(lastAt), nowMs) };
    })
    .filter((p) => p.days >= IDLE_NOTIFY_DAYS);
  if (idle.length === 0) return { idle: 0, sent: 0 };

  const { data: logged } = await db
    .from("push_idle_log")
    .select("project_id, last_activity_at")
    .in("project_id", idle.map((p) => p.id as string));
  const seen = new Set((logged ?? []).map((r) => `${r.project_id}|${Date.parse(r.last_activity_at as string)}`));
  const fresh = idle.filter((p) => !seen.has(`${p.id}|${Date.parse(p.lastAt)}`));
  if (fresh.length === 0) return { idle: idle.length, sent: 0 };

  if (fresh.length <= 3) {
    for (const p of fresh) {
      await sendPush("project_idle", {
        title: `Project diam ${p.days} hari`,
        body: `${clip(p.name as string, 60)}${p.stage ? ` · tahap terakhir: ${stageLabel(p.stage as string)}` : ""}`,
        url: `/projects/${p.id}`,
        tag: `idle-${p.id}`,
      });
    }
  } else {
    await sendPush("project_idle", {
      title: `${fresh.length} project diam ≥ ${IDLE_NOTIFY_DAYS} hari`,
      body: clip(fresh.map((p) => `${p.name} (${p.days} hr)`).join(", "), 120),
      url: "/status",
      tag: "idle-ringkas",
    });
  }
  await db
    .from("push_idle_log")
    .upsert(fresh.map((p) => ({ project_id: p.id, last_activity_at: p.lastAt })), { ignoreDuplicates: true });
  return { idle: idle.length, sent: fresh.length };
}
