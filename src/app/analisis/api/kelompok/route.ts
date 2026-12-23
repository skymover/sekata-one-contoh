import { z } from "zod";
import { gagal, izinAnalisis, json } from "@/lib/analisis-api";
import { catat } from "@/lib/log";

const id = z.string().regex(/^[A-Za-z0-9_.:~@+-]{1,160}$/);
const schema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("simpan"), id,
    data: z.object({ label: z.string().min(1).max(60), quos: z.array(z.string().min(1).max(120)).min(1).max(200), nama: z.string().max(160), diubah: z.string().max(40) }),
  }),
  z.object({ op: z.literal("hapus"), id }),
]);

export async function GET(request: Request) {
  const izin = await izinAnalisis(request);
  if (izin.tolak) return izin.tolak;
  const { data, error } = await izin.supabase.from("analisis_kelompok").select("id, label, quos, nama, diubah").order("id");
  return error ? gagal("Could not read groups.", 502) : json({ docs: data });
}

export async function POST(request: Request) {
  const izin = await izinAnalisis(request);
  if (izin.tolak) return izin.tolak;
  const p = schema.safeParse(await request.json().catch(() => null));
  if (!p.success) return gagal("Invalid data.", 400);
  const t = izin.supabase.from("analisis_kelompok");
  const { error } = p.data.op === "simpan" ? await t.upsert({ id: p.data.id, ...p.data.data }) : await t.delete().eq("id", p.data.id);
  if (error) return gagal("Could not save the group.", 502);
  await catat(izin.userId, p.data.op, `Kelompok QUO ${p.data.op === "simpan" ? p.data.data.nama || p.data.id : p.data.id}`);
  return json({ ok: true });
}
