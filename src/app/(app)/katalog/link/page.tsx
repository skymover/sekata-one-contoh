import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { KatalogLinksManager } from "@/components/katalog-links-manager";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import { getKatalogLinks } from "@/lib/data";
import { canEditKatalog } from "@/lib/roles";

export const metadata: Metadata = { title: "Link katalog klien" };

export default function KatalogLinksPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/katalog" className="link tap text-sm">
        ← Katalog material
      </Link>
      <PageHeader
        title="Link katalog klien"
        subtitle="Bagikan katalog material tanpa login (tanpa harga, RO, proyek, atau catatan internal)."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <LinksContent />
      </Suspense>
    </div>
  );
}

async function LinksContent() {
  const user = await getCurrentUser();
  if (!canEditKatalog(user)) redirect("/katalog");

  const links = await getKatalogLinks();
  return <KatalogLinksManager links={links} />;
}
