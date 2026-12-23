import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActivityTracker } from "@/components/activity-tracker";
import { KirimanPapan } from "@/components/kiriman-papan";
import { Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import type { Kiriman } from "@/lib/kiriman";
import { canSeeAnalisis, canSeeOperasional } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pengiriman" };

export default function OperasionalPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 md:py-8">
      <ActivityTracker />
      <Suspense fallback={<Skeleton className="h-96" />}><Isi /></Suspense>
    </main>
  );
}

async function Isi() {
  const user = await getCurrentUser();
  if (!canSeeOperasional(user)) redirect("/analisis");
  const { data, error } = await (await createClient()).from("kiriman")
    .select("id, tanggal, barang, penerima, alamat, diminta_oleh, cara_kirim, no_resi, keputusan, rencana_kembali, kembali, catatan")
    .order("tanggal", { ascending: false }).order("created_at", { ascending: false }).limit(1000);
  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-3">
        {/* Halaman Analisis = route handler HTML, jadi harus navigasi penuh. */}
        {canSeeAnalisis(user) ? <a href="/analisis" className="tap link">← Analisis penjualan</a> : <span className="text-sm text-muted">{user.full_name}</span>}
        <form method="post" action="/keluar"><button className="btn-ghost">Keluar</button></form>
      </div>
      {error ? <p className="card p-6">Data gagal dibuka. Muat ulang halaman ini.</p> : <KirimanPapan data={data as Kiriman[]} />}
    </>
  );
}
