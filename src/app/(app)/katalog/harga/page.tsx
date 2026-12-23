import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { KatalogSellPrices } from "@/components/katalog-sell-prices";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import { getMaterialOptions, getSellPrices } from "@/lib/data";
import { canEditKatalog, canSeeHargaJual } from "@/lib/roles";

export const metadata: Metadata = { title: "Harga jual katalog" };

export default function HargaJualPage() {
  return (
    <div className="space-y-4">
      <Link href="/katalog" className="link tap text-sm">
        ← Katalog material
      </Link>
      <PageHeader
        title="Harga jual & instalasi"
        subtitle="Daftar harga penawaran dan preset Kalkulator Bidang."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <HargaJualContent />
      </Suspense>
    </div>
  );
}

async function HargaJualContent() {
  const user = await getCurrentUser();
  if (!canSeeHargaJual(user)) redirect("/katalog");

  const canEdit = canEditKatalog(user);
  const [items, materials] = await Promise.all([
    getSellPrices(),
    canEdit ? getMaterialOptions() : Promise.resolve([]),
  ]);

  return <KatalogSellPrices items={items} materials={materials} canEdit={canEdit} />;
}
