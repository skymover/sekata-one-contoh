import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { requireAdmin } from "@/lib/auth";
import { batasMenit } from "@/lib/sesi";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Log aktivitas" };

type Row = {
  id: number;
  jenis: "sesi" | "simpan" | "ubah" | "hapus";
  catatan: string | null;
  created_at: string;
  last_seen_at: string | null;
  logout_at: string | null;
  profiles: { full_name: string } | null;
};

const fmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const jam = (t: string) => fmt.format(new Date(t));
// Dipisah dari komponen: halaman ini dirender per request (createClient memanggil connection()).
const currentTime = () => Date.now();

function teks(r: Row, now: number) {
  if (r.jenis !== "sesi") return `${{ simpan: "Simpan", ubah: "Ubah", hapus: "Hapus" }[r.jenis]} · ${r.catatan ?? ""}`;
  const login = r.catatan ? `Login (${r.catatan})` : "Login";
  if (r.logout_at) return `${login} · logout ${jam(r.logout_at)}`;
  const last = r.last_seen_at ?? r.created_at;
  return now - new Date(last).getTime() > batasMenit(Boolean(r.catatan)) * 60_000 ? `${login} · berakhir otomatis, terakhir aktif ${jam(last)}` : `${login} · masih aktif, terakhir dipakai ${jam(last)}`;
}

export default function ActivityPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Log aktivitas" subtitle="Login, logout, dan perubahan data. 100 terbaru, disimpan 90 hari." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Activity />
      </Suspense>
    </div>
  );
}

async function Activity() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_log")
    .select("id, jenis, catatan, created_at, last_seen_at, logout_at, profiles(full_name)")
    .order("id", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as Row[];
  const now = currentTime();
  return (
    <div className="card divide-y divide-line">
      {rows.length === 0 && <p className="p-3 text-sm text-muted">{error ? "Log gagal dibaca. Muat ulang halaman." : "Belum ada aktivitas."}</p>}
      {rows.map((r) => (
        <div key={r.id} className="flex items-start justify-between gap-3 p-3 text-sm">
          <span className="min-w-0 break-words">
            <strong>{r.profiles?.full_name ?? "?"}</strong> {teks(r, now)}
          </span>
          <span className="shrink-0 text-xs text-muted tabular-nums">{jam(r.created_at)}</span>
        </div>
      ))}
    </div>
  );
}
