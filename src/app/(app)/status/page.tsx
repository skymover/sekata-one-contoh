import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClockIcon } from "@/components/icons";
import { PageHeader, Skeleton } from "@/components/page-header";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { ProgressBar } from "@/components/status-badge";
import { StatusSelect } from "@/components/status-select";
import { StatusUpdateForm } from "@/components/status-update-form";
import { TimeAgo } from "@/components/time-ago";
import { getCurrentUser } from "@/lib/auth";
import { getProjectCovers, getProjectSearch, getProjects, getStatusUpdates } from "@/lib/data";
import { canEditProject, isReadOnly } from "@/lib/roles";
import { planText, stageLabel } from "@/lib/stages";
import { STATUS_LABEL, STATUS_ORDER, type StatusUpdate } from "@/lib/types";

export const metadata: Metadata = { title: "Status project" };

/** Project yang belum selesai dan tidak di-update lebih dari ini diberi penanda. */
const IDLE_DAYS = 3;

const COLUMN_ACCENT = {
  ongoing: "border-t-ongoing",
  pending: "border-t-pending",
  done: "border-t-done",
} as const;

export default function StatusPage() {
  return (
    <>
      <PageHeader
        title="Status project"
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-done" /> Live: halaman ini
            update otomatis
          </span>
        }
      />
      <Suspense
        fallback={
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Skeleton className="h-96" />
            <Skeleton className="h-96" />
            <Skeleton className="h-96" />
          </div>
        }
      >
        <Board />
      </Suspense>
    </>
  );
}

async function Board() {
  const [user, projects, covers, updates] = await Promise.all([
    getCurrentUser(),
    getProjects(),
    getProjectCovers(),
    getStatusUpdates(undefined, 200),
  ]);
  const search = await getProjectSearch(projects);

  const lastUpdate = new Map<string, StatusUpdate>();
  // Aktivitas terakhir per project (update apa pun); project tanpa update pakai tanggal dibuat.
  const lastActivity = new Map<string, number>(projects.map((p) => [p.id, Date.parse(p.created_at)]));
  for (const u of updates) {
    if (u.note && !lastUpdate.has(u.project_id)) lastUpdate.set(u.project_id, u);
    lastActivity.set(u.project_id, Math.max(lastActivity.get(u.project_id) ?? 0, Date.parse(u.created_at)));
  }
  // eslint-disable-next-line react-hooks/purity -- waktu render server dipakai untuk hitung umur update
  const now = Date.now();
  const idleDays = (id: string) => Math.floor((now - (lastActivity.get(id) ?? now)) / 86_400_000);

  return (
    <div className="space-y-8">
      <RealtimeRefresh tables={["projects", "status_updates", "photos"]} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {STATUS_ORDER.map((status) => {
          // Yang belum selesai: paling lama tanpa update di atas, supaya cepat ketahuan.
          const list = projects
            .filter((p) => p.status === status)
            .sort((a, b) =>
              status === "done"
                ? (lastActivity.get(b.id) ?? 0) - (lastActivity.get(a.id) ?? 0)
                : (lastActivity.get(a.id) ?? 0) - (lastActivity.get(b.id) ?? 0),
            );
          return (
            <section
              key={status}
              className={`rounded-lg border border-line border-t-4 bg-bg/50 p-3 ${COLUMN_ACCENT[status]}`}
            >
              <h2 className="mb-3 flex items-center justify-between text-sm font-bold">
                {STATUS_LABEL[status]}
                <span className="text-xs font-normal text-muted tabular-nums">{list.length}</span>
              </h2>
              <div className="space-y-2">
                {list.length === 0 && <p className="py-6 text-center text-xs text-muted">Kosong</p>}
                {list.map((p) => {
                  const cover = covers.get(p.id);
                  const last = lastUpdate.get(p.id);
                  return (
                    <div key={p.id} className="card overflow-hidden">
                      {cover?.cover && (
                        <Link href={`/projects/${p.id}`} className="block focus-visible:-outline-offset-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={cover.cover.thumbUrl} alt="" className="aspect-[4/3] w-full object-cover" />
                        </Link>
                      )}
                      <div className="space-y-2 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/projects/${p.id}`} className="flex min-h-11 min-w-0 flex-col justify-center">
                            <div className="truncate text-sm font-bold">{p.name}</div>
                            <div className="text-xs text-muted">
                              {[p.city, `${cover?.count ?? 0} foto`].filter(Boolean).join(" · ")}
                            </div>
                          </Link>
                          {canEditProject(user) && <StatusSelect id={p.id} status={p.status} />}
                        </div>
                        {status !== "done" && idleDays(p.id) > IDLE_DAYS && (
                          <div className="badge border-pending/40 bg-pending/5 font-bold text-pending-ink">
                            <ClockIcon width={14} height={14} />
                            {idleDays(p.id)} hari tanpa update
                          </div>
                        )}
                        {p.stage && status !== "done" && (
                          <div className="text-xs font-bold">
                            {stageLabel(p.stage, undefined, p.stage_partial)}
                            {p.eta && (
                              <span className="font-normal text-muted">
                                {" "}· ETA {new Date(p.eta).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}
                              </span>
                            )}
                          </div>
                        )}
                        {status !== "done" && p.install_date && (
                          <div className="text-xs text-muted">
                            Pasang {planText(p.install_date, p.install_confirmed)}
                          </div>
                        )}
                        {status !== "done" && (
                          <div className="flex items-center gap-2">
                            <ProgressBar value={p.progress} />
                            <span className="w-9 text-right text-xs text-muted tabular-nums">{p.progress}%</span>
                          </div>
                        )}
                        {last && (
                          <p className="line-clamp-2 text-xs text-muted">
                            “{last.note}” · <TimeAgo iso={last.created_at} />
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {!isReadOnly(user) && (
        <div className="max-w-xl">
          <StatusUpdateForm
            user={user}
            projects={projects
              .filter((p) => p.status !== "done")
              .map((p) => ({ ...p, search: search.get(p.id) }))}
          />
        </div>
      )}
    </div>
  );
}
