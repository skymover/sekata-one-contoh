import type { Metadata } from "next";
import { Suspense } from "react";
import { createProject } from "@/actions/projects";
import { PageHeader, Skeleton } from "@/components/page-header";
import { ProjectForm } from "@/components/project-form";
import { requireProjectEditor } from "@/lib/auth";
import { getDesignTags, getSpvs } from "@/lib/data";

export const metadata: Metadata = { title: "Project baru" };

export default function NewProjectPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Project baru" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <AdminOnly />
      </Suspense>
    </div>
  );
}

async function AdminOnly() {
  await requireProjectEditor();
  const [tags, spvs] = await Promise.all([getDesignTags(), getSpvs()]);
  return <ProjectForm action={createProject} tags={tags} spvs={spvs} />;
}
