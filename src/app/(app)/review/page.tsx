import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { requireAdmin } from "@/lib/auth";
import { countPhotos, getDesignTags, getPhotos, getProjects } from "@/lib/data";
import { ReviewCard } from "./review-card";

export const metadata: Metadata = { title: "Review tag" };

/** Kartu per batch (habis dibagi 2/3 kolom). */
const BATCH = 24;

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <>
      <PageHeader
        title="Review tag foto"
        subtitle="Foto After & Preview desain otomatis ikut tag desain project-nya. Di sini: foto yang belum punya kategori, foto After/desain yang belum ber-tag, atau koreksi per foto."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        {searchParams.then((sp) => (
          <ReviewList
            projectId={typeof sp.project === "string" ? sp.project : undefined}
            batch={batchParam(sp.hal)}
          />
        ))}
      </Suspense>
    </>
  );
}

/** ?hal= → nomor batch, mulai dari 1. */
function batchParam(value: string | string[] | undefined) {
  const n = Number(value);
  return Number.isInteger(n) && n > 1 ? Math.min(n, 10_000) : 1;
}

/** Tanpa project: antrean foto belum ber-tag. Dengan ?project=: semua foto project itu. Per batch lewat ?hal=. */
async function ReviewList({ projectId, batch }: { projectId?: string; batch: number }) {
  await requireAdmin();
  const filter = projectId ? { projectId } : { unreviewed: true };
  const [photos, total, tags, projects] = await Promise.all([
    getPhotos({ ...filter, limit: BATCH, offset: (batch - 1) * BATCH }),
    countPhotos(filter),
    getDesignTags(),
    getProjects(),
  ]);
  const projectNames = new Map(projects.map((p) => [p.id, p.name]));

  if (photos.length === 0 && total === 0 && !projectId) {
    return <p className="card p-8 text-center text-sm text-muted">Semua foto sudah direview.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((p) => (
          <ReviewCard
            key={p.id}
            photo={p}
            tags={tags}
            projectName={projectNames.get(p.project_id) ?? ""}
          />
        ))}
      </div>
      <BatchNav batch={batch} total={total} shown={photos.length} projectId={projectId} />
    </div>
  );
}

function BatchNav({
  batch,
  total,
  shown,
  projectId,
}: {
  batch: number;
  total: number;
  shown: number;
  projectId?: string;
}) {
  const last = Math.ceil(total / BATCH);
  if (last <= 1 && batch === 1) return null;
  const href = (n: number) => {
    const sp = new URLSearchParams();
    if (projectId) sp.set("project", projectId);
    if (n > 1) sp.set("hal", String(n));
    const qs = sp.toString();
    return qs ? `/review?${qs}` : "/review";
  };
  const from = (batch - 1) * BATCH;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="text-muted tabular-nums">
        {shown > 0 ? `Foto ${from + 1}–${from + shown} dari ${total}` : "Batch ini sudah kosong."}
      </span>
      <span className="flex gap-2">
        {batch > 1 && (
          <Link href={href(Math.min(batch - 1, Math.max(last, 1)))} className="btn-ghost border border-line">
            ← Batch sebelumnya
          </Link>
        )}
        {batch < last && (
          <Link href={href(batch + 1)} className="btn-ghost border border-line">
            Batch berikutnya →
          </Link>
        )}
      </span>
    </div>
  );
}
