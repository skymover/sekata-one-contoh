import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deleteProject, updateProject } from "@/actions/projects";
import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader, Skeleton } from "@/components/page-header";
import { PhotoGrid } from "@/components/photo-grid";
import { ProjectForm } from "@/components/project-form";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { ProgressBar, StatusBadge } from "@/components/status-badge";
import { HalfDot } from "@/components/partial-toggle";
import { StatusUpdateForm } from "@/components/status-update-form";
import { UpdateNote, type StageOption } from "@/components/update-note";
import { TimeAgo } from "@/components/time-ago";
import { getCurrentUser } from "@/lib/auth";
import {
  countPhotos,
  getDesignTags,
  getOpenFlags,
  getPhotos,
  getProject,
  getProjectOptions,
  getProjects,
  getSpvs,
  getStatusUpdates,
  photoFlags,
} from "@/lib/data";
import { FlagButton, ResolveButton } from "@/components/flag-button";
import { FlagIcon } from "@/components/icons";
import { PHOTO_CATEGORIES } from "@/lib/photo-category";
import {
  getStage,
  itemNames,
  planText,
  stagesFor,
  stagesForUser,
  stageStates,
  type Stage,
  type StageStates,
} from "@/lib/stages";
import { BILLING_LABEL, canEditProject, isReadOnly, isSuperuser } from "@/lib/roles";
import { type Project } from "@/lib/types";
import { updateHeadline } from "@/lib/updates";

export const metadata: Metadata = { title: "Detail project" };

/** Foto terbaru yang tampil di halaman project. */
const PHOTO_LIMIT = 200;

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <Skeleton className="mb-4 h-10 w-64" />
          <Skeleton className="h-96" />
        </>
      }
    >
      {params.then(({ id }) => (
        <ProjectDetail id={id} />
      ))}
    </Suspense>
  );
}

async function ProjectDetail({ id }: { id: string }) {
  const [user, project, photos, updates, tags, spvs] = await Promise.all([
    getCurrentUser(),
    getProject(id),
    getPhotos({ projectId: id, limit: PHOTO_LIMIT }),
    getStatusUpdates(id),
    getDesignTags(),
    getSpvs(),
  ]);
  // Jumlah semua foto project; perlu query count hanya kalau batas tampil tercapai.
  const [flags, photoCount] = await Promise.all([
    getOpenFlags({ projectId: id }),
    photos.length < PHOTO_LIMIT
      ? photos.length
      : countPhotos({ projectId: id }).then((n) => Math.max(n, photos.length)),
  ]);
  const flagByTarget = new Map(flags.map((f) => [f.target_id, f]));
  if (!project) notFound();

  const tagLabels = Object.fromEntries(tags.map((t) => [t.slug, t.label]));
  const designTypes = project.design_tags;
  const isAdmin = isSuperuser(user);
  const canEdit = canEditProject(user);

  // Panel koreksi foto: superuser, atau pengisi yang punya foto di-flag di project ini.
  const photoFlagMap = photoFlags(flags);
  const fixer = isAdmin || Object.values(photoFlagMap).some((f) => f.assignee === user.id);
  const edit = fixer
    ? {
        superuser: isAdmin,
        tags,
        projects: await getProjectOptions(await getProjects()),
      }
    : undefined;

  // updates urut terbaru dulu; keadaan tahap dihitung dari yang terlama.
  const states = stageStates(project, [...updates].reverse());

  // Pilihan tahap saat edit update: tahap yang boleh diisi user ini, plus tahap lama update itu.
  const stageOption = (s: Stage): StageOption => ({
    key: s.key,
    label: s.label,
    partial: Boolean(s.partial),
    eta: s.eta ?? null,
    plan: Boolean(s.plan),
  });
  const editStages = stagesForUser(project, user);
  const editOptions = (stage: string | null) => {
    const old = getStage(stage);
    return [...editStages, ...(old && !editStages.includes(old) ? [old] : [])].map(stageOption);
  };

  // Nomor tahap pemasangan, dihitung dari update terlama.
  const pasangNo = new Map<string, number>();
  [...updates].reverse().filter((u) => u.stage === "pasang").forEach((u, i) => pasangNo.set(u.id, i + 1));

  return (
    <div className="space-y-8">
      <RealtimeRefresh tables={["photos", "status_updates"]} />
      <PageHeader
        title={project.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={project.status} />
            {project.city}
            {project.client_name && <span>· {project.client_name}</span>}
          </span>
        }
        actions={
          <Link href={`/upload?project=${project.id}`} className="btn-primary">
            Upload foto
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="card space-y-3 p-4 text-sm md:col-span-1">
          {project.status !== "done" && (
            <div>
              <div className="eyebrow mb-1.5 tabular-nums">Progress {project.progress}%</div>
              <ProgressBar value={project.progress} />
            </div>
          )}
          <Info
            label="Jenis barang"
            value={
              itemNames(project).join(", ") +
              (project.premium_material ? " · material premium" : "")
            }
          />
          <Info
            label="SPV penanggung jawab"
            value={spvs.filter((s) => project.spv_ids.includes(s.id)).map((s) => s.full_name).join(", ")}
          />
          <Info label="Tagihan" value={project.billing && BILLING_LABEL[project.billing]} />
          <Info label="No. QUO" value={project.quo_no} mono />
          <Info label="No. RO" value={project.ro_no} mono />
          <Info
            label="Rencana pasang"
            value={project.install_date && planText(project.install_date, project.install_confirmed)}
          />
          <Info label="Alamat" value={project.address} />
          <div>
            <div className="eyebrow mb-1">Jenis desain</div>
            <div className="flex flex-wrap gap-2">
              {designTypes.length === 0 && <span className="text-muted">—</span>}
              {designTypes.map((t) => (
                <Link key={t} href={`/galeri?tag=${t}`} className="chip hover:border-gold-400">
                  {tagLabels[t] ?? t}
                </Link>
              ))}
            </div>
            {isAdmin && photos.length > 0 && (
              <Link href={`/review?project=${project.id}`} className="link tap mt-1 text-sm">
                Koreksi tag / kategori semua foto →
              </Link>
            )}
          </div>
          {project.lat !== null && project.lng !== null && (
            <a
              className="link tap text-sm"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps?q=${project.lat},${project.lng}`}
            >
              Buka di Google Maps ↗
            </a>
          )}
          {project.notes && <Info label="Catatan" value={project.notes} />}
        </div>

        <div className="space-y-3 md:col-span-2">
          <StageSteps project={project} states={states} />
          {!isReadOnly(user) && (
            <StatusUpdateForm project={{ ...project, states: Object.fromEntries(states) }} user={user} />
          )}
          <div className="card divide-y divide-line">
            {updates.length === 0 && <p className="p-4 text-sm text-muted">Belum ada update.</p>}
            {updates.map((u) => (
              <div
                key={u.id}
                id={`update-${u.id}`}
                className={`scroll-mt-20 p-3 text-sm ${flagByTarget.has(u.id) ? "bg-red-50" : ""}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span>{u.author?.full_name ?? "—"}</span>
                  <span className="flex items-center gap-2">
                    <TimeAgo iso={u.created_at} />
                    {u.edited_at && <span title={new Date(u.edited_at).toLocaleString("id-ID")}>· diedit</span>}
                    {isAdmin && <FlagButton type="update" id={u.id} />}
                  </span>
                </div>
                {flagByTarget.has(u.id) && (
                  <p className="mt-1 flex items-center justify-between gap-2 text-sm text-red-700">
                    <span className="flex items-center gap-1.5">
                      <FlagIcon width={14} height={14} className="shrink-0" />
                      {flagByTarget.get(u.id)!.reason}
                    </span>
                    {(isAdmin || flagByTarget.get(u.id)!.assignee === user.id) && (
                      <ResolveButton flagId={flagByTarget.get(u.id)!.id} />
                    )}
                  </p>
                )}
                {updateHeadline(u) && (
                  <p className="mt-0.5 font-bold">
                    {updateHeadline(u, pasangNo.get(u.id))}
                    {u.eta && (
                      <span className="font-normal text-muted">
                        {" "}·{" "}
                        {getStage(u.stage)?.plan
                          ? `Rencana pasang ${planText(u.eta, Boolean(u.confirmed))}`
                          : `${getStage(u.stage)?.eta ?? "ETA"} ${new Date(u.eta).toLocaleDateString("id-ID", { dateStyle: "medium" })}`}
                      </span>
                    )}
                  </p>
                )}
                <UpdateNote
                  id={u.id}
                  note={u.note}
                  stage={u.stage}
                  partial={u.partial}
                  eta={u.eta}
                  confirmed={Boolean(u.confirmed)}
                  stages={u.billing ? null : editOptions(u.stage)}
                  canEdit={isAdmin || u.created_by === user.id}
                />

              </div>
            ))}
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="section-title tabular-nums">Foto ({photoCount})</h2>
        {photos.length === 0 && <p className="text-sm text-muted">Belum ada foto.</p>}
        {photoCount > photos.length && (
          <p className="text-xs text-muted">Menampilkan {photos.length} foto terbaru.</p>
        )}
        {[...PHOTO_CATEGORIES, { key: null, label: "Tanpa kategori" }].map((c) => {
          const list = photos.filter((ph) => ph.category === c.key);
          if (list.length === 0) return null;
          return (
            <div key={c.key ?? "none"}>
              <h3 className="mb-2 text-sm font-bold">
                {c.label} <span className="font-normal text-muted tabular-nums">({list.length})</span>
              </h3>
              <PhotoGrid
                photos={list}
                tagLabels={tagLabels}
                flags={photoFlagMap}
                edit={edit}
                userId={user.id}
              />
            </div>
          );
        })}
      </section>

      {canEdit && (
        <details className="group">
          <summary className="link py-3 text-sm font-bold">Edit project</summary>
          <div className="mt-4 space-y-6">
            <ProjectForm
              action={updateProject.bind(null, project.id)}
              project={project}
              tags={tags}
              spvs={spvs}
            />
            {isAdmin && (
            <form action={deleteProject.bind(null, project.id)} className="card border-red-200 p-4">
              <p className="mb-2 text-sm">Hapus project beserta semua fotonya. Tidak bisa dibatalkan.</p>
              <ConfirmButton
                message={`Hapus "${project.name}" dan ${photoCount} foto?`}
                className="btn border border-red-300 text-red-700 hover:bg-red-50"
              >
                Hapus project
              </ConfirmButton>
            </form>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

function Info({ label, value, mono }: { label: string; value: string | null | undefined; mono?: boolean }) {
  return (
    <div>
      <div className="eyebrow mb-1">{label}</div>
      {/* mono = nomor dokumen: angka sejajar, tetap Lato. */}
      <div className={`break-words ${mono ? "tabular-nums" : ""}`}>{value || <span className="text-muted">—</span>}</div>
    </div>
  );
}

function StageSteps({ project, states }: { project: Project; states: StageStates }) {
  // Urutan hanya panduan: tahap boleh paralel/tertukar, centang = beres, ◐ = baru sebagian.
  const flow = stagesFor(project);
  return (
    <div className="card p-4">
      <div className="mb-3 flex items-baseline justify-between text-sm">
        <span className="font-bold">Tahapan</span>
        {itemNames(project).length > 0 ? (
          <span className="text-xs text-muted tabular-nums">Progress {project.progress}%</span>
        ) : (
          <span className="text-xs text-pending-ink">Jenis barang belum diset</span>
        )}
      </div>
      <ol className="space-y-1.5">
        {flow.map((s, i) => {
          const state =
            s.key === project.stage && project.status !== "done"
              ? "now"
              : project.status === "done" || states.get(s.key) === "done"
                ? "done"
                : states.get(s.key) === "partial"
                  ? "partial"
                  : "next";
          const partial = project.status !== "done" && states.get(s.key) === "partial";
          return (
            <li key={s.key} className="flex items-center gap-2 text-sm">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${
                  state === "done"
                    ? "bg-done text-white"
                    : state === "now"
                      ? "bg-accent text-white"
                      : state === "partial"
                        ? "text-pending-ink"
                        : "border border-line text-muted"
                }`}
              >
                {state === "done" ? "✓" : state === "partial" ? <HalfDot className="h-5 w-5" /> : i + 1}
              </span>
              <span className={state === "next" ? "text-muted" : state === "now" ? "font-bold" : ""}>
                {s.label}
              </span>
              {partial && <span className="text-xs text-pending-ink">· sebagian</span>}
              {state === "now" && project.eta && !s.plan && (
                <span className="text-xs text-muted">
                  · ETA {new Date(project.eta).toLocaleDateString("id-ID", { dateStyle: "medium" })}
                </span>
              )}
              {state === "now" && s.plan && project.install_date && (
                <span className="text-xs text-muted">
                  · {planText(project.install_date, project.install_confirmed)}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
