import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { SurveyStatusBadge } from "@/components/survey-status-badge";
import { getCurrentUser } from "@/lib/auth";
import { getSurveys } from "@/lib/data";
import { canWriteSurvey } from "@/lib/roles";
import {
  SURVEY_STATUSES,
  SURVEY_STATUS_LABEL,
  formatM2,
  formatTanggal,
  statusFilter,
  type SurveyStatus,
} from "@/lib/survey";

export const metadata: Metadata = { title: "Survey lapangan" };

export default function SurveyListPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Survey lapangan" />
          <Skeleton className="h-96" />
        </>
      }
    >
      {searchParams.then((sp) => (
        <SurveyList status={statusFilter(typeof sp.status === "string" ? sp.status : undefined)} />
      ))}
    </Suspense>
  );
}

async function SurveyList({ status }: { status: SurveyStatus | null }) {
  const [user, surveys] = await Promise.all([getCurrentUser(), getSurveys(status)]);
  const canWrite = canWriteSurvey(user);

  const tabs: { value: SurveyStatus | null; label: string; href: string }[] = [
    { value: null, label: "Semua", href: "/survey" },
    ...SURVEY_STATUSES.map((s) => ({
      value: s,
      label: SURVEY_STATUS_LABEL[s],
      href: `/survey?status=${s}`,
    })),
  ];

  return (
    <div className="space-y-6">
      <RealtimeRefresh tables={["surveys", "survey_bidang"]} />
      <PageHeader
        title="Survey lapangan"
        subtitle={`${surveys.length} survey${status ? ` · ${SURVEY_STATUS_LABEL[status]}` : ""}`}
        actions={
          canWrite && (
            <Link href="/survey/baru" className="btn-primary">
              + Survey baru
            </Link>
          )
        }
      />

      <div className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
        {tabs.map((t) => {
          const active = status === t.value;
          return (
            <Link
              key={t.label}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`chip shrink-0 focus-visible:-outline-offset-2 ${
                active ? "border-ink bg-ink text-bg" : "hover:bg-bg"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>

      {surveys.length === 0 ? (
        <div className="card space-y-3 p-8 text-center">
          <p className="text-sm text-muted">
            {status
              ? `Belum ada survey berstatus ${SURVEY_STATUS_LABEL[status]}.`
              : "Belum ada survey lapangan. Catat ukuran bidang dan foto dari kunjungan lokasi."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {status && (
              <Link href="/survey" className="btn-ghost">
                Lihat semua survey
              </Link>
            )}
            {canWrite && (
              <Link href="/survey/baru" className="btn-primary">
                + Buat survey baru
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {surveys.map((s) => {
            const spv = s.spv_nama || s.spv?.full_name || "—";
            return (
              <Link
                key={s.id}
                href={`/survey/${s.id}`}
                className="card block space-y-2.5 p-4 transition-colors duration-150 ease-out hover:border-gold-400"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-bold break-words">{s.proyek}</h2>
                    <div className="mt-0.5 text-xs text-muted tabular-nums">
                      {formatTanggal(s.tanggal)} · SPV: {spv}
                    </div>
                  </div>
                  <SurveyStatusBadge status={s.status} />
                </div>

                {s.lokasi && <p className="line-clamp-1 text-sm text-muted">{s.lokasi}</p>}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-sm tabular-nums">
                  <span>
                    <b>{s.jumlah_bidang}</b> bidang · <b>{formatM2(s.total_m2)} m²</b>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {s.quo_no && (
                      <span className="badge border-done/30 bg-done/10 font-bold text-ink">
                        {s.quo_no}
                      </span>
                    )}
                    {s.project?.name && (
                      <span className="max-w-44 truncate text-xs text-gold-700">
                        {s.project.name}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
