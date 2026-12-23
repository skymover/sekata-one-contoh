import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import { canEditProject } from "@/lib/roles";
import { getProjectCovers, getProjectSearch, getProjects } from "@/lib/data";
import { ProjectGrid } from "./project-grid";

export const metadata: Metadata = { title: "Project" };

export default function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Project" />
          <Skeleton className="h-96" />
        </>
      }
    >
      {searchParams.then((sp) => (
        <ProjectList query={typeof sp.q === "string" ? sp.q : ""} />
      ))}
    </Suspense>
  );
}

async function ProjectList({ query }: { query: string }) {
  const [user, projects, covers] = await Promise.all([
    getCurrentUser(),
    getProjects(),
    getProjectCovers(),
  ]);
  const search = await getProjectSearch(projects);

  return (
    <>
      <PageHeader
        title="Project"
        subtitle={`${projects.length} project`}
        actions={
          canEditProject(user) && (
            <Link href="/projects/new" className="btn-primary">
              + Project baru
            </Link>
          )
        }
      />
      <ProjectGrid
        initialQuery={query}
        items={projects.map((p) => {
          const c = covers.get(p.id);
          return {
            project: p,
            coverUrl: c?.cover?.thumbUrl ?? null,
            photoCount: c?.count ?? 0,
            search: search.get(p.id) ?? "",
          };
        })}
      />
    </>
  );
}
