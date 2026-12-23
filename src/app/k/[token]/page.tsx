import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { PublicKatalogView } from "@/components/public-katalog-view";
import { getPublicKatalog } from "@/lib/data";

export const metadata: Metadata = {
  title: "Katalog Material",
  robots: { index: false, follow: false },
};

export default function PublicKatalogPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Katalog Material" />
          <Skeleton className="h-96" />
        </>
      }
    >
      {params.then(({ token }) => (
        <PublicKatalogContent token={token} />
      ))}
    </Suspense>
  );
}

async function PublicKatalogContent({ token }: { token: string }) {
  const data = await getPublicKatalog(token);
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Katalog Material"
        subtitle={`${data.materials.length} pilihan material`}
      />
      <PublicKatalogView materials={data.materials} riwayat={data.riwayat} />
    </div>
  );
}
