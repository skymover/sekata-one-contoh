import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LaporanView } from "@/components/laporan-view";
import { PageHeader, Skeleton } from "@/components/page-header";
import { MirrorBanner } from "@/components/pipeline-badges";
import { requireLaporanUser } from "@/lib/auth";
import {
  getLaporan1b,
  getLatestPipelineBatch,
  getPipelineRows,
  getSalesTarget,
} from "@/lib/data";
import {
  availableLaporanYears,
  currentYearJakarta,
  tahunFilter,
} from "@/lib/pipeline";

export const metadata: Metadata = { title: "Laporan pipeline" };

export default function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<{ tahun?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <PageHeader title="Laporan pipeline" />
          <Skeleton className="h-24" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      {searchParams.then((sp) => {
        const defaultYear = currentYearJakarta();
        const year = tahunFilter(typeof sp.tahun === "string" ? sp.tahun : undefined, defaultYear);
        return <LaporanContent year={year} defaultYear={defaultYear} />;
      })}
    </Suspense>
  );
}

async function LaporanContent({ year, defaultYear }: { year: number; defaultYear: number }) {
  await requireLaporanUser();
  const [rows, laporan1bRows, monthlyTarget, batch] = await Promise.all([
    getPipelineRows(),
    getLaporan1b(year),
    getSalesTarget(year),
    getLatestPipelineBatch(),
  ]);

  const years = [...new Set([...availableLaporanYears(rows, defaultYear), year])].sort((a, b) => b - a);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Laporan pipeline ${year}`}
        subtitle="Ringkasan bulanan, hasil penawaran, dan performa per sales (fase cermin, baca-saja)."
        actions={
          <Link href="/pipeline" className="btn-ghost">
            ← Daftar pipeline
          </Link>
        }
      />

      <MirrorBanner batch={batch} />

      <LaporanView
        year={year}
        years={years}
        rows={rows}
        laporan1bRows={laporan1bRows}
        monthlyTarget={monthlyTarget}
      />
    </div>
  );
}
