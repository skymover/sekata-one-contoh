import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import { getProjectOptions, getProjects } from "@/lib/data";
import { isReadOnly } from "@/lib/roles";
import { Uploader } from "./uploader";

export const metadata: Metadata = { title: "Upload foto" };

export default function UploadPage({ searchParams }: PageProps<"/upload">) {
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        title="Upload foto instalasi"
        subtitle="Pilih project, lalu pilih foto. Lokasi & tanggal dibaca otomatis dari foto."
      />
      <Suspense fallback={<Skeleton className="h-72" />}>
        {searchParams.then((sp) => (
          <UploadSection initialProject={typeof sp.project === "string" ? sp.project : ""} />
        ))}
      </Suspense>
    </div>
  );
}

async function UploadSection({ initialProject }: { initialProject: string }) {
  if (isReadOnly(await getCurrentUser()))
    return <p className="card p-4 text-sm text-muted">Akun Owner hanya bisa melihat, jadi tidak bisa upload foto.</p>;
  const projects = await getProjects();
  return (
    <Uploader
      projects={await getProjectOptions(projects)}
      initialProject={initialProject}
    />
  );
}
