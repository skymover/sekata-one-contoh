/** Gangguan sementara di layanan AI: boleh dicoba lagi. `pesan` = kalimat untuk user kalau semua percobaan gagal. */
export class Sementara extends Error {
  pesan?: string;
  constructor(m: string, pesan?: string) { super(m); this.pesan = pesan; }
}

/** Urutan model: yang utama dulu, tapi model yang baru saja macet dipindah ke belakang selama 10 menit supaya user tidak menunggu setiap kali. */
export function urutanModel(semua: string[], istirahat: Map<string, number>, kini: number) {
  const macet = (m: string) => (istirahat.get(m) ?? 0) > kini;
  return [...semua.filter((m) => !macet(m)), ...semua.filter(macet)];
}

/** Layanan AI kadang diam total, di awal atau di tengah jawaban (diukur 23 Des 2026: 1 dari 6 panggilan), padahal ulangannya dijawab 1-9 detik.
 *  `kerja` dibatalkan kalau tidak ada kabar (`hidup()`) selama `batas[i]` ms, lalu diulang. Galat lain dan pembatalan user tidak diulang. */
export async function ulangi<T>(kerja: (sinyal: AbortSignal, hidup: () => void, ke: number) => Promise<T>, sinyal: AbortSignal, batas: number[], gagal?: (ke: number) => void): Promise<T> {
  for (let i = 0; ; i++) {
    const macet = new AbortController();
    let jam: ReturnType<typeof setTimeout> | undefined;
    const hidup = () => { clearTimeout(jam); jam = setTimeout(() => macet.abort(), batas[i]); };
    hidup();
    try { return await kerja(AbortSignal.any([sinyal, macet.signal]), hidup, i); }
    catch (e) {
      sinyal.throwIfAborted();
      // TypeError = fetch gagal tersambung atau koneksinya putus.
      const sementara = macet.signal.aborted || e instanceof Sementara || e instanceof TypeError;
      if (!sementara) throw e;
      console.warn("ai: percobaan", i + 1, macet.signal.aborted ? `diam ${batas[i]} ms` : (e as Error).message);
      gagal?.(i);
      if (i === batas.length - 1) throw new Sementara((e instanceof Sementara && e.pesan) || "The AI service is not responding right now. Try again in a minute.");
    } finally { clearTimeout(jam); }
  }
}
