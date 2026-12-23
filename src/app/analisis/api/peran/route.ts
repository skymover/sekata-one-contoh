import { z } from "zod";
import { gagal, izinAnalisis, json } from "@/lib/analisis-api";
import { catat } from "@/lib/log";
import { PERAN_DEMO, TEAM_LABEL } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ peran: z.enum(PERAN_DEMO) });

/** Ganti peran sendiri: khusus akun demo (app_metadata.demo, hanya bisa dipasang lewat service role). Developer tidak pernah termasuk. */
export async function POST(request: Request) {
  const izin = await izinAnalisis(request);
  if (izin.tolak) return izin.tolak;
  if (!izin.demo) return gagal("Only the demo account can switch roles.", 403);
  const p = schema.safeParse(await request.json().catch(() => null));
  if (!p.success) return gagal("Unknown role.", 400);
  const { error } = await createAdminClient().from("profiles").update({ teams: [p.data.peran] }).eq("id", izin.userId);
  if (error) return gagal("Could not switch the role.", 502);
  await catat(izin.userId, "ubah", `Akun demo: peran ${TEAM_LABEL[p.data.peran]}`);
  return json({ ok: true });
}
