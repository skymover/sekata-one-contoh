import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { KatalogAdminActions } from "@/components/katalog-admin-actions";
import { PerluDicekBadge } from "@/components/katalog-badges";
import { KatalogPhotoViewer } from "@/components/katalog-photo-viewer";
import { KatalogPricesSection } from "@/components/katalog-prices-section";
import { KatalogRiwayatSection } from "@/components/katalog-riwayat-section";
import { PageHeader, Skeleton } from "@/components/page-header";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { getCurrentUser } from "@/lib/auth";
import { getMaterialDetail } from "@/lib/data";
import { CEK_LABEL } from "@/lib/katalog";
import { canAddRiwayat, canEditKatalog, canSeeHargaModal } from "@/lib/roles";

export const metadata: Metadata = { title: "Detail material" };

export default function MaterialDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      {params.then(({ slug }) => (
        <MaterialDetailContent slug={slug} />
      ))}
    </Suspense>
  );
}

async function MaterialDetailContent({ slug }: { slug: string }) {
  const user = await getCurrentUser();
  const showModal = canSeeHargaModal(user);
  const detail = await getMaterialDetail(slug, { includePrices: showModal });
  if (!detail) notFound();

  const { material, history, prices } = detail;
  const isAdmin = canEditKatalog(user);
  const canAdd = canAddRiwayat(user);
  const titleText = material.nama ? `${material.kode} — ${material.nama}` : material.kode;

  return (
    <div className="space-y-8">
      <RealtimeRefresh tables={["materials", "material_history"]} />

      <div>
        <Link href="/katalog" className="link tap mb-2 text-sm">
          ← Katalog material
        </Link>
        <PageHeader
          title={titleText}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted">/{material.slug}</span>
              {material.jenis && <span className="badge border-line bg-card font-bold text-gold-700">{material.jenis}</span>}
              {!material.aktif && <span className="badge border-line bg-bg text-muted">Nonaktif</span>}
              <PerluDicekBadge cek={material.cek} />
            </span>
          }
          actions={
            isAdmin && (
              <Link href={`/katalog/${material.slug}/edit`} className="btn-primary">
                Edit material
              </Link>
            )
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
        <div className="md:col-span-2">
          <KatalogPhotoViewer
            thumbUrl={material.thumbUrl}
            fotoUrl={material.fotoUrl}
            alt={titleText}
          />
        </div>

        <section className="card space-y-4 p-4 text-sm md:col-span-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Info label="Kode" value={material.kode} tabular />
            <Info label="Jenis" value={material.jenis} />
            <Info label="Finish" value={material.finish} />
            <Info label="Lebar" value={material.lebar} tabular />
            <div className="sm:col-span-2">
              <Info label="Cocok untuk" value={material.cocok} />
            </div>
            <div className="sm:col-span-2">
              <Info label="Catatan (tampil ke klien)" value={material.catatan} />
            </div>
          </div>

          {material.cek.length > 0 && (
            <div className="rounded-lg border border-pending/40 bg-pending/10 px-3 py-2 text-xs text-ink">
              <span className="font-bold text-pending-ink">Perlu dicek: </span>
              {material.cek.map((c) => CEK_LABEL[c] ?? c).join(", ")}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div>
              <div className="eyebrow mb-1">
                Catatan internal <span className="text-[10px] font-bold text-ink">(internal)</span>
              </div>
              <div className="whitespace-pre-line break-words">
                {material.catatan_internal || <span className="text-muted">—</span>}
              </div>
            </div>
            <div>
              <div className="eyebrow mb-1">
                Item Accurate <span className="text-[10px] font-bold text-ink">(internal)</span>
              </div>
              <div className="break-words tabular-nums">
                {material.item_accurate || <span className="text-muted">—</span>}
              </div>
            </div>
          </div>
        </section>
      </div>

      <KatalogRiwayatSection
        materialId={material.id}
        rows={history}
        canAdd={canAdd}
        currentUserId={user.id}
        isAdmin={isAdmin}
      />

      {showModal && (
        <KatalogPricesSection materialId={material.id} prices={prices} canEdit={isAdmin} />
      )}

      {isAdmin && (
        <KatalogAdminActions materialId={material.id} kode={material.kode} aktif={material.aktif} />
      )}
    </div>
  );
}

function Info({
  label,
  value,
  tabular,
}: {
  label: string;
  value: string | null | undefined;
  tabular?: boolean;
}) {
  return (
    <div>
      <div className="eyebrow mb-1">{label}</div>
      <div className={`whitespace-pre-line break-words ${tabular ? "tabular-nums" : ""}`}>
        {value || <span className="text-muted">—</span>}
      </div>
    </div>
  );
}
