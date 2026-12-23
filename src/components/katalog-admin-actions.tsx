"use client";

import { useState, useTransition } from "react";
import { deleteMaterial, toggleMaterialAktif } from "@/actions/katalog";

export function KatalogAdminActions({
  materialId,
  kode,
  aktif,
}: {
  materialId: string;
  kode: string;
  aktif: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="space-y-3">
      <h2 className="section-title">Kelola material</h2>
      {error && (
        <p aria-live="polite" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="text-sm">
          <div className="font-bold">{aktif ? "Material aktif" : "Material nonaktif"}</div>
          <div className="text-xs text-muted">
            {aktif
              ? "Tampil di katalog tim dan halaman link klien."
              : "Disembunyikan dari non-admin dan link klien."}
          </div>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setError(null);
            start(async () => {
              const res = await toggleMaterialAktif(materialId, !aktif);
              if (res?.error) setError(res.error);
            });
          }}
          className="btn-ghost"
        >
          {pending ? "Memproses…" : aktif ? "Nonaktifkan" : "Aktifkan"}
        </button>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3 border-red-200 p-4">
        <p className="text-sm text-ink">
          Hapus material beserta seluruh riwayat, harga modal, dan fotonya. Tidak bisa dibatalkan.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (
              !window.confirm(
                `Hapus material "${kode}" beserta seluruh riwayat test print, harga modal, dan fotonya?`,
              )
            ) {
              return;
            }
            setError(null);
            start(async () => {
              const res = await deleteMaterial(materialId);
              if (res?.error) setError(res.error);
            });
          }}
          className="btn border border-red-300 text-red-700 hover:bg-red-50"
        >
          {pending ? "Menghapus…" : "Hapus material"}
        </button>
      </div>
    </section>
  );
}
