import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { ProgressBar, StatusBadge } from "@/components/status-badge";
import { TimeAgo } from "@/components/time-ago";
import { getCurrentUser } from "@/lib/auth";
import { FlagInbox } from "@/components/flag-inbox";
import { CameraIcon, ClipboardIcon, PencilIcon } from "@/components/icons";
import { countPhotos, getOpenFlags, getPhotos, getProjects, getStatusUpdates } from "@/lib/data";
import { canBatchUpdate, isFieldOnly, isReadOnly, isSuperuser } from "@/lib/roles";
import { planText, stageLabel } from "@/lib/stages";
import type { Profile, Project } from "@/lib/types";
import { updateHeadline } from "@/lib/updates";

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<PageHeader title="Beranda" />}>
        <Greeting />
      </Suspense>
      <Suspense
        fallback={
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        }
      >
        <Dashboard />
      </Suspense>
    </>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  if (isFieldOnly(user)) return <PageHeader title={`Halo, ${user.full_name}`} />;
  return (
    <PageHeader
      title={`Halo, ${user.full_name}`}
      subtitle="Ringkasan project dan foto terbaru."
      actions={
        <div className="flex gap-2">
          {canBatchUpdate(user) && (
            <Link href="/barang" className="btn-ghost border border-line">
              Barang & tagihan
            </Link>
          )}
          {!isReadOnly(user) && (
            <Link href="/upload" className="btn-primary">
              Upload foto
            </Link>
          )}
        </div>
      }
    />
  );
}

async function Dashboard() {
  const user = await getCurrentUser();
  if (isFieldOnly(user)) return <FieldHome user={user} />;
  const [flags, projects, photos, updates] = await Promise.all([
    getOpenFlags(isSuperuser(user) ? {} : { assignee: user.id }),
    getProjects(),
    getPhotos({ limit: 12 }),
    getStatusUpdates(undefined, 8),
  ]);
  const ongoing = projects.filter((p) => p.status === "ongoing");
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  // Cukup jumlahnya: tidak perlu ambil baris & signed URL foto antrean review.
  const unreviewed = user.role === "admin" ? await countPhotos({ unreviewed: true }) : 0;

  const stats = [
    { label: "Project ongoing", value: ongoing.length, href: "/status" },
    { label: "Total project", value: projects.length, href: "/projects" },
    user.role === "admin"
      ? { label: "Foto perlu review", value: unreviewed, href: "/review" }
      : { label: "Foto terbaru", value: photos.length, href: "/galeri" },
  ];

  return (
    <div className="space-y-8">
      <FlagInbox flags={flags} title={isSuperuser(user) ? "Flag terbuka" : "Perlu diperbaiki"} />
      <div className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="card p-4 transition-colors duration-150 ease-out hover:border-gold-400"
          >
            <div className="text-3xl font-light tabular-nums md:text-4xl">{s.value}</div>
            <div className="mt-1 text-xs text-muted">{s.label}</div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-5 md:gap-6">
        <section className="md:col-span-3">
          <h2 className="section-title">Sedang berjalan</h2>
          <div className="card divide-y divide-line overflow-hidden">
            {ongoing.length === 0 && (
              <p className="p-4 text-sm text-muted">Belum ada project ongoing.</p>
            )}
            {ongoing.slice(0, 8).map((p) => (
              <Link key={p.id} href={`/projects/${p.id}`} className="block p-4 hover:bg-bg focus-visible:-outline-offset-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold">{p.name}</div>
                    <div className="text-xs text-muted">
                      {[p.city ?? "—", p.stage && stageLabel(p.stage, undefined, p.stage_partial)].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <ProgressBar value={p.progress} />
                  <span className="w-9 text-right text-xs text-muted tabular-nums">{p.progress}%</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="md:col-span-2">
          <h2 className="section-title">Update terbaru</h2>
          <div className="card divide-y divide-line overflow-hidden">
            {updates.length === 0 && <p className="p-4 text-sm text-muted">Belum ada update.</p>}
            {updates.map((u) => (
              <div key={u.id} className="p-3 text-sm">
                <div className="flex justify-between gap-2 text-xs text-muted">
                  <span className="truncate">{projectName.get(u.project_id)}</span>
                  <TimeAgo iso={u.created_at} />
                </div>
                {updateHeadline(u) && <div className="mt-0.5 text-xs font-bold">{updateHeadline(u)}</div>}
                {u.note && <div className="mt-0.5">{u.note}</div>}
                {u.author && <div className="text-xs text-muted">— {u.author.full_name}</div>}
              </div>
            ))}
          </div>
        </section>
      </div>

      {photos.length > 0 && (
        <section>
          <div className="mb-3 flex items-start justify-between gap-3">
            <h2 className="section-title mb-0">Foto terbaru</h2>
            {/* Area ketuk 44px tanpa menambah tinggi baris. */}
            <Link href="/galeri" className="link -my-3 py-3 text-sm">
              Lihat galeri →
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
            {photos.map((p) => (
              <Link key={p.id} href={`/projects/${p.project_id}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.thumbUrl} alt="" className="aspect-square w-full rounded-lg object-cover" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Beranda SPV lapangan: tombol aksi besar + proyek yang dipegang. Tanpa statistik. */
async function FieldHome({ user }: { user: Profile }) {
  const [all, flags] = await Promise.all([getProjects(), getOpenFlags({ assignee: user.id })]);
  const projects = all.filter((p) => p.status !== "done");
  const mine = projects.filter((p) => p.spv_ids.includes(user.id));
  const list = mine.length ? mine : projects;

  return (
    <div className="space-y-8">
      <FlagInbox flags={flags} title="Perlu diperbaiki" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Link
          href="/upload"
          className="card flex flex-col items-center gap-2 p-5 text-center transition-colors duration-150 ease-out hover:border-gold-400"
        >
          <CameraIcon width={32} height={32} className="text-gold-600" />
          <span className="font-bold">Upload foto</span>
        </Link>
        <Link
          href="/survey"
          className="card flex flex-col items-center gap-2 p-5 text-center transition-colors duration-150 ease-out hover:border-gold-400"
        >
          <ClipboardIcon width={32} height={32} className="text-gold-600" />
          <span className="font-bold">Survey lapangan</span>
        </Link>
        <Link
          href="/status#update"
          className="card col-span-2 flex flex-col items-center gap-2 p-5 text-center transition-colors duration-150 ease-out hover:border-gold-400 sm:col-span-1"
        >
          <PencilIcon width={32} height={32} className="text-gold-600" />
          <span className="font-bold">Kirim update</span>
        </Link>
      </div>

      <section>
        <h2 className="section-title">{mine.length ? "Proyek kamu" : "Proyek berjalan"}</h2>
        {!mine.length && (
          <p className="mb-3 text-xs text-muted">Belum ada proyek yang ditugaskan ke kamu, jadi semua ditampilkan.</p>
        )}
        <div className="space-y-2">
          {list.length === 0 && <p className="card p-4 text-sm text-muted">Tidak ada proyek berjalan.</p>}
          {list.map((p) => (
            <FieldCard key={p.id} p={p} />
          ))}
        </div>
      </section>
    </div>
  );
}

function FieldCard({ p }: { p: Project }) {
  return (
    <div className="card space-y-2 p-4">
      <Link href={`/projects/${p.id}`} className="flex min-h-11 flex-col justify-center">
        <div className="font-bold">{p.name}</div>
        <div className="text-xs text-muted">{[p.city, p.address].filter(Boolean).join(" · ")}</div>
      </Link>
      <div className="text-sm">
        {p.stage ? stageLabel(p.stage, undefined, p.stage_partial) : <span className="text-muted">Belum ada tahap</span>}
        {p.install_date && (
          <span className="text-muted"> · Pasang {planText(p.install_date, p.install_confirmed)}</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <ProgressBar value={p.progress} />
        <span className="w-9 text-right text-xs text-muted tabular-nums">{p.progress}%</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link href={`/projects/${p.id}#update`} className="btn-ghost border border-line text-center">
          Update
        </Link>
        <Link href={`/upload?project=${p.id}`} className="btn-ghost border border-line text-center">
          Foto
        </Link>
      </div>
    </div>
  );
}
