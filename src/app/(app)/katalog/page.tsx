import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KatalogGrid } from "@/components/katalog-grid";
import { PageHeader, Skeleton } from "@/components/page-header";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { getCurrentUser } from "@/lib/auth";
import { getMaterials } from "@/lib/data";
import { jenisFilter, type JenisMaterial } from "@/lib/katalog";
import { canEditKatalog, canSeeHargaJual } from "@/lib/roles";

export const metadata: Metadata = { title: "Katalog material" };

export default function KatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; jenis?: string | string[]; semua?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Katalog material" />
          <Skeleton className="h-96" />
        </>
      }
    >
      {searchParams.then((sp) => (
        <KatalogContent
          initialQuery={typeof sp.q === "string" ? sp.q : ""}
          initialJenis={jenisFilter(typeof sp.jenis === "string" ? sp.jenis : undefined)}
          semua={sp.semua === "1"}
        />
      ))}
    </Suspense>
  );
}

async function KatalogContent({
  initialQuery,
  initialJenis,
  semua,
}: {
  initialQuery: string;
  initialJenis: JenisMaterial | null;
  semua: boolean;
}) {
  const user = await getCurrentUser();
  const isAdmin = canEditKatalog(user);
  const showAll = isAdmin && semua;
  const materials = await getMaterials({ includeInactive: showAll });

  return (
    <div className="space-y-6">
      <RealtimeRefresh tables={["materials"]} />
      <PageHeader
        title="Katalog material"
        subtitle={`${materials.length} material${showAll ? " (termasuk nonaktif)" : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canSeeHargaJual(user) && (
              <Link href="/katalog/harga" className="btn-ghost">
                Harga jual
              </Link>
            )}
            {isAdmin && (
              <Link href="/katalog/link" className="btn-ghost">
                Link klien
              </Link>
            )}
            {isAdmin && (
              <Link href="/katalog/baru" className="btn-primary">
                + Material baru
              </Link>
            )}
          </div>
        }
      />

      <KatalogGrid
        key={`${showAll ? "all" : "active"}|${initialJenis ?? ""}`}
        materials={materials}
        initialQuery={initialQuery}
        initialJenis={initialJenis}
        isAdmin={isAdmin}
        showAll={showAll}
      />
    </div>
  );
}
