import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { HARGA_PER, KURS, PENYEDIA, biaya, sebulan } from "@/lib/ai-biaya";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pemakaian AI" };

type Baris = { bulan: string; user_id: string; sibuk: boolean; tanya: number; ditolak: number; masuk: number; cache: number; keluar: number; awal: string; akhir: string };
const angka = (n: number) => Math.round(n).toLocaleString("id-ID");
const rp = (n: number) => `Rp ${angka(n)}`;
const namaBulan = (b: string) => new Date(b + "-01T00:00:00Z").toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const jumlah = (b: Baris[], k: "tanya" | "ditolak" | "masuk" | "cache" | "keluar") => b.reduce((n, x) => n + Number(x[k]), 0);
const currentTime = () => Date.now();

export default function AiUsagePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Pemakaian AI" />
      <Suspense fallback={<Skeleton className="h-96" />}><Isi /></Suspense>
    </div>
  );
}

async function Isi() {
  const user = await getCurrentUser();
  if (!user.teams.includes("developer")) redirect("/analisis");
  const supabase = await createClient();
  const [{ data, error }, { data: orang }] = await Promise.all([supabase.from("ai_pemakaian").select("*"), supabase.from("profiles").select("id, full_name")]);
  if (error) return <p className="card p-6">Data gagal dibuka. Muat ulang halaman ini.</p>;
  const semua = data as Baris[], nama = new Map((orang ?? []).map((o) => [o.id, o.full_name as string])), kini = currentTime();
  if (!semua.length) return <p className="card p-6 text-sm text-muted">Belum ada pertanyaan ke AI.</p>;
  const awal = semua.map((b) => b.awal).sort()[0], bulan = [...new Set(semua.map((b) => b.bulan))].sort().reverse();
  const perkiraan = PENYEDIA.map((p) => [p.nama, sebulan(biaya(p, semua), awal, kini)] as const);
  return (
    <div className="space-y-6">
      <section className="card p-4 md:p-5">
        <h2 className="text-sm text-muted">Perkiraan biaya sebulan kalau pindah dari Aria</h2>
        {perkiraan[0][1] === null ? <p className="mt-2">Belum bisa dihitung. Butuh data minimal 7 hari.</p> : (
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">{perkiraan.map(([n, v]) => <div key={n}><dt className="text-sm">{n}</dt><dd className="text-2xl tabular-nums">{rp(v!)}</dd></div>)}</dl>
        )}
      </section>
      {bulan.map((b) => {
        const isi = semua.filter((x) => x.bulan === b), user = [...new Set(isi.map((x) => x.user_id))].map((id) => [id, isi.filter((x) => x.user_id === id)] as const).sort((x, y) => jumlah(y[1], "masuk") - jumlah(x[1], "masuk"));
        return (
          <section key={b} className="card p-4 md:p-5">
            <h2 className="font-bold">{namaBulan(b)}</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-xl text-right text-sm tabular-nums">
                <thead className="text-xs text-muted"><tr><th className="pb-2 text-left font-normal">Nama</th><th className="pb-2 font-normal">Tanya</th><th className="pb-2 font-normal">Token masuk</th><th className="pb-2 font-normal">dari cache</th><th className="pb-2 font-normal">Token keluar</th>{PENYEDIA.map((p) => <th key={p.nama} className="pb-2 pl-3 font-normal">{p.nama}</th>)}</tr></thead>
                <tbody>
                  {[...user.map(([id, x]) => [id, nama.get(id) ?? "?", x] as const), ["total", "Total", isi] as const].map(([id, n, x]) => (
                    <tr key={id} className={`border-t border-line ${id === "total" ? "font-bold" : ""}`}>
                      <td className="py-2 text-left">{n}</td><td>{angka(jumlah(x, "tanya"))}</td><td>{angka(jumlah(x, "masuk"))}</td><td>{angka(jumlah(x, "cache"))}</td><td>{angka(jumlah(x, "keluar"))}</td>
                      {PENYEDIA.map((p) => <td key={p.nama} className="pl-3">{rp(biaya(p, x))}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      <p className="text-sm text-muted">Harga per {HARGA_PER}, kurs Rp {angka(KURS)}, belum termasuk pajak dan biaya top up. Data disimpan 90 hari.</p>
    </div>
  );
}
