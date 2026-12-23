import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { MirrorBanner } from "@/components/pipeline-badges";
import { PipelineList } from "@/components/pipeline-list";
import { requirePipelineReader } from "@/lib/auth";
import { getLatestPipelineBatch, getPipelineRows } from "@/lib/data";
import {
  bulanFilter,
  currentYearJakarta,
  picFilter,
  pipelineTabFilter,
  salesBucketFilter,
} from "@/lib/pipeline";
import { canSeeLaporan, canUsePipeline, isFapOnlyPipeline } from "@/lib/roles";

export const metadata: Metadata = { title: "Pipeline sales" };

type PipelineSearchParams = {
  status?: string | string[];
  sales?: string | string[];
  pic?: string | string[];
  bulan?: string | string[];
  q?: string | string[];
};

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<PipelineSearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <PageHeader title="Pipeline sales" />
          <Skeleton className="h-24" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      {searchParams.then((sp) => (
        <PipelineContent
          tab={pipelineTabFilter(str(sp.status))}
          sales={salesBucketFilter(str(sp.sales))}
          pic={picFilter(str(sp.pic))}
          bulan={bulanFilter(str(sp.bulan))}
          q={str(sp.q)}
        />
      ))}
    </Suspense>
  );
}

async function PipelineContent({
  tab,
  sales,
  pic,
  bulan,
  q,
}: {
  tab: ReturnType<typeof pipelineTabFilter>;
  sales: ReturnType<typeof salesBucketFilter>;
  pic: ReturnType<typeof picFilter>;
  bulan: string;
  q: string;
}) {
  const user = await requirePipelineReader();
  const [rows, batch] = await Promise.all([getPipelineRows(), getLatestPipelineBatch()]);
  const year = currentYearJakarta();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pipeline sales"
        subtitle={`${rows.length} baris cermin Reporting 2026 v2`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canSeeLaporan(user) && (
              <Link href="/laporan" className="btn-ghost">
                Laporan
              </Link>
            )}
            {canUsePipeline(user) && (
              <Link href="/pipeline/tempel" className="btn-ghost">
                Tempel chat WA
              </Link>
            )}
          </div>
        }
      />

      <MirrorBanner batch={batch} fapOnly={isFapOnlyPipeline(user)} />

      <PipelineList
        key={`${tab}|${sales}|${pic}|${bulan}|${q}`}
        rows={rows}
        initialTab={tab}
        initialSales={sales}
        initialPic={pic}
        initialBulan={bulan}
        initialQuery={q}
        currentYear={year}
      />
    </div>
  );
}
