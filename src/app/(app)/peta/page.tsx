import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProjectMap } from "@/components/map";
import { STATUS_COLOR, type MapProject } from "@/components/map/types";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getProjectCovers, getProjects } from "@/lib/data";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/types";

export const metadata: Metadata = { title: "Peta instalasi" };

export default function PetaPage() {
  return (
    <>
      <PageHeader
        title="Peta instalasi"
        subtitle="Klik titik untuk melihat foto project."
        actions={
          <div className="flex gap-3 text-xs text-muted">
            {STATUS_ORDER.map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />
                {STATUS_LABEL[s]}
              </span>
            ))}
          </div>
        }
      />
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <MapSection />
      </Suspense>
    </>
  );
}

async function MapSection() {
  const [projects, covers] = await Promise.all([getProjects(), getProjectCovers()]);

  const onMap: MapProject[] = projects
    .filter((p) => p.lat !== null && p.lng !== null)
    .map((p) => {
      const c = covers.get(p.id);
      return {
        id: p.id,
        name: p.name,
        city: p.city,
        status: p.status,
        progress: p.progress,
        lat: p.lat!,
        lng: p.lng!,
        photoCount: c?.count ?? 0,
        thumbs: (c?.thumbs ?? []).map((t) => t.thumbUrl),
      };
    });
  const missing = projects.filter((p) => p.lat === null || p.lng === null);

  return (
    <div className="space-y-3">
      <div className="card h-[70vh] overflow-hidden">
        <ProjectMap projects={onMap} />
      </div>
      {missing.length > 0 && (
        <div className="text-xs text-muted">
          <p>Belum ada titik peta:</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {missing.map((p) => (
              <Link key={p.id} href={`/projects/${p.id}`} className="link tap text-xs">
                {p.name}
              </Link>
            ))}
          </div>
          <p>Titik terisi otomatis dari GPS foto, atau set manual di halaman project.</p>
        </div>
      )}
    </div>
  );
}
