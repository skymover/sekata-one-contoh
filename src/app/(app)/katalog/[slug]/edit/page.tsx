import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { KatalogMaterialForm } from "@/components/katalog-material-form";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import { getMaterialDetail } from "@/lib/data";
import { toMaterialForm } from "@/lib/katalog";
import { canEditKatalog } from "@/lib/roles";

export const metadata: Metadata = { title: "Edit material" };

export default function EditMaterialPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Suspense fallback={<Skeleton className="h-96" />}>
        {params.then(({ slug }) => (
          <EditMaterialContent slug={slug} />
        ))}
      </Suspense>
    </div>
  );
}

async function EditMaterialContent({ slug }: { slug: string }) {
  const user = await getCurrentUser();
  if (!canEditKatalog(user)) redirect(`/katalog/${slug}`);

  const detail = await getMaterialDetail(slug);
  if (!detail) notFound();

  const { material } = detail;

  return (
    <>
      <Link href={`/katalog/${material.slug}`} className="link tap text-sm">
        ← Detail material
      </Link>
      <PageHeader
        title={`Edit ${material.kode}`}
        subtitle={material.nama || `/${material.slug}`}
      />
      <KatalogMaterialForm
        initialMaterialId={material.id}
        initialForm={toMaterialForm(material)}
        initialPhotoUrl={material.fotoUrl}
      />
    </>
  );
}
