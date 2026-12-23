import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { KatalogMaterialForm } from "@/components/katalog-material-form";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import { emptyMaterialForm } from "@/lib/katalog";
import { canEditKatalog } from "@/lib/roles";

export const metadata: Metadata = { title: "Material baru" };

export default function NewMaterialPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/katalog" className="link tap text-sm">
        ← Katalog material
      </Link>
      <PageHeader title="Material baru" subtitle="Tambahkan data material, catatan klien, dan foto sampel." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewMaterialContent />
      </Suspense>
    </div>
  );
}

async function NewMaterialContent() {
  const user = await getCurrentUser();
  if (!canEditKatalog(user)) redirect("/katalog");

  return (
    <KatalogMaterialForm
      initialMaterialId={null}
      initialForm={emptyMaterialForm()}
      initialPhotoUrl={null}
    />
  );
}
