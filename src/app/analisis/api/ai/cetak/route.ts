import { z } from "zod";
import { antreCetak } from "@/lib/ai/dokumen";
import { gagal, izinAnalisis, json } from "@/lib/analisis-api";
import { aksesAi } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";

const boleh = async (request: Request) => {
  const izin = await izinAnalisis(request);
  return izin.tolak ? { tolak: izin.tolak } : aksesAi(izin.teams, izin.demo) !== "developer" ? { tolak: gagal("Your account cannot print here.", 403) } : { userId: izin.userId };
};
/** PDF atau cetak kertas: masuk antrean, dikerjakan PC kantor. */
export async function POST(request: Request) {
  const izin = await boleh(request);
  if (izin.tolak) return izin.tolak;
  const p = z.object({ nomor: z.string().regex(/^(QUO|RO)\/[A-Z]+-[A-Z]+\/\d{4}-\d{3,}$/), kertas: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!p.success) return gagal("Unknown document.", 400);
  const id = await antreCetak(izin.userId, p.data.nomor, p.data.kertas);
  return id ? json({ id }) : gagal("Could not queue it. Try again.", 500);
}
/** Status antrean; dengan &file=1 PDF-nya sendiri. */
export async function GET(request: Request) {
  const izin = await boleh(request);
  if (izin.tolak) return izin.tolak;
  const q = new URL(request.url).searchParams, id = z.uuid().safeParse(q.get("id"));
  if (!id.success) return gagal("Unknown print job.", 400);
  const admin = createAdminClient(), { data } = await admin.from("ai_cetak").select("nomor, kertas, status, pesan, file").eq("id", id.data).eq("user_id", izin.userId).maybeSingle();
  if (!data) return gagal("Unknown print job.", 404);
  if (!q.get("file")) return json({ status: data.status, pesan: data.pesan, kertas: data.kertas, pdf: Boolean(data.file) });
  const { data: isi } = data.file ? await admin.storage.from("ai-pdf").download(data.file) : { data: null };
  if (!isi) return gagal("This PDF is no longer stored. Ask for it again in the chat.", 404);
  return new Response(isi, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${data.nomor.replaceAll("/", "-")}.pdf"`, "Cache-Control": "private, no-store" } });
}
