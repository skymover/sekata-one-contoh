import { NextResponse, type NextRequest } from "next/server";
import { isHubEnabled } from "@/lib/hub";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyIdleProjects } from "@/lib/push-notify";

/** Cron Vercel harian (vercel.json): pengingat project diam. Vercel mengirim `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Log cukup 90 hari, supaya tidak memakan jatah database gratis.
  const { error: logErr } = await createAdminClient().from("audit_log").delete().lt("created_at", new Date(Date.now() - 90 * 86_400_000).toISOString());
  if (logErr) console.error("cron: bersih log gagal", logErr.message);
  const { error: aiErr } = await createAdminClient().from("ai_log").delete().lt("dibuat", new Date(Date.now() - 90 * 86_400_000).toISOString());
  if (aiErr) console.error("cron: bersih log AI gagal", aiErr.message);
  if (!isHubEnabled()) {
    // Hub mati: tidak kirim notifikasi, tapi tetap sentuh database supaya project Supabase gratis tidak di-pause karena sepi.
    const { error } = await createAdminClient().from("profiles").select("id").limit(1);
    if (error) console.error("cron: ping database gagal", error.message);
    return NextResponse.json({ skipped: "hub nonaktif", db: error ? "gagal" : "ok" }, { status: error ? 500 : 200 });
  }
  const result = await notifyIdleProjects();
  return NextResponse.json(result);
}
