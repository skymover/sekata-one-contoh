import { z } from "zod";
import { antreCetak, simpanKeAccurate } from "@/lib/ai/dokumen";
import { siapkanRahasia } from "@/lib/ai/rahasia";
import { gagal, izinAnalisis, json } from "@/lib/analisis-api";
import { catat } from "@/lib/log";
import { aksesAi } from "@/lib/roles";

export const maxDuration = 90;

/** Tombol simpan di kartu draft: hanya developer, hanya draft miliknya. Isinya datang dari database, bukan dari browser. RO yang tersimpan langsung dicetak. */
export async function POST(request: Request) {
  const izin = await izinAnalisis(request);
  if (izin.tolak) return izin.tolak;
  if (aksesAi(izin.teams, izin.demo) !== "developer") return gagal("Your account cannot save documents here.", 403);
  const p = z.object({ id: z.uuid() }).safeParse(await request.json().catch(() => null));
  if (!p.success) return gagal("Unknown draft.", 400);
  await siapkanRahasia();
  const h = await simpanKeAccurate(izin.userId, p.data.id);
  if (!h.ok) return gagal(h.pesan, 409);
  await catat(izin.userId, "simpan", `${h.nomor} ${h.jenis === "hapus" ? "dihapus dari" : "disimpan ke"} Accurate lewat Ask AI`);
  return json({ ...h, cetak: h.cetak ? await antreCetak(izin.userId, h.nomor, true) : null });
}
