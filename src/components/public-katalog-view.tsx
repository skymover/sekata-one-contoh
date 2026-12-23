"use client";

import { useEffect, useMemo, useState } from "react";
import { XIcon } from "@/components/icons";
import { RiwayatHasilBadge } from "@/components/katalog-badges";
import { JENIS_MATERIAL, formatTanggalRiwayat, type JenisMaterial } from "@/lib/katalog";
import { matchesQuery, normalize } from "@/lib/search";
import type { PublicMaterial, PublicRiwayat } from "@/lib/types";

function searchText(m: PublicMaterial): string {
  return normalize([m.kode, m.nama, m.jenis, m.finish, m.cocok, m.catatan].filter(Boolean).join(" "));
}

export function PublicKatalogView({
  materials,
  riwayat,
}: {
  materials: PublicMaterial[];
  riwayat: PublicRiwayat[];
}) {
  const [query, setQuery] = useState("");
  const [jenis, setJenis] = useState<JenisMaterial | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  const riwayatBySlug = useMemo(() => {
    const map = new Map<string, PublicRiwayat[]>();
    for (const r of riwayat) {
      const list = map.get(r.material) ?? [];
      list.push(r);
      map.set(r.material, list);
    }
    return map;
  }, [riwayat]);

  const availableJenis = useMemo(
    () => JENIS_MATERIAL.filter((j) => materials.some((m) => m.jenis === j)),
    [materials],
  );

  const shown = materials.filter((m) => {
    if (jenis && m.jenis !== jenis) return false;
    if (query.trim() && !matchesQuery(searchText(m), query)) return false;
    return true;
  });

  const selected = selectedSlug ? materials.find((m) => m.slug === selectedSlug) ?? null : null;
  const selectedHistory = selected ? riwayatBySlug.get(selected.slug) ?? [] : [];

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedSlug(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  if (materials.length === 0) {
    return (
      <div className="card p-8 text-center text-sm text-muted">
        Katalog material belum tersedia saat ini.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <input
          type="search"
          aria-label="Cari material"
          className="input max-w-xl"
          placeholder="Cari kode, nama, finish, atau kegunaan…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        {availableJenis.length > 0 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
            <button
              type="button"
              onClick={() => setJenis(null)}
              aria-pressed={jenis === null}
              className={`chip shrink-0 focus-visible:-outline-offset-2 ${
                jenis === null ? "border-ink bg-ink text-bg" : "hover:bg-bg"
              }`}
            >
              Semua jenis
            </button>
            {availableJenis.map((j) => {
              const active = jenis === j;
              return (
                <button
                  key={j}
                  type="button"
                  onClick={() => setJenis(active ? null : j)}
                  aria-pressed={active}
                  className={`chip shrink-0 focus-visible:-outline-offset-2 ${
                    active ? "border-ink bg-ink text-bg" : "hover:bg-bg"
                  }`}
                >
                  {j}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="card space-y-3 p-8 text-center">
          <p className="text-sm text-muted">Tidak ada material yang cocok.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setJenis(null);
            }}
            className="btn-ghost"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((m) => {
            const histCount = riwayatBySlug.get(m.slug)?.length ?? 0;
            return (
              <button
                key={m.slug}
                type="button"
                onClick={() => setSelectedSlug(m.slug)}
                className="card flex flex-col overflow-hidden text-left transition-colors duration-150 ease-out hover:border-gold-400"
              >
                {m.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.thumbUrl}
                    alt={m.nama ? `${m.kode} — ${m.nama}` : m.kode}
                    width={480}
                    height={360}
                    loading="lazy"
                    className="aspect-[4/3] w-full bg-bg object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-bg text-xs text-muted">
                    Foto belum tersedia
                  </div>
                )}

                <div className="flex w-full flex-1 flex-col justify-between gap-2 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold tracking-wide text-ink tabular-nums">{m.kode}</span>
                      {m.jenis && <span className="text-xs font-bold text-gold-700">{m.jenis}</span>}
                    </div>
                    {m.nama && <div className="text-sm font-bold text-ink">{m.nama}</div>}
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                      {m.finish && <span>Finish: {m.finish}</span>}
                      {m.lebar && <span className="tabular-nums">Lebar: {m.lebar}</span>}
                    </div>
                    {m.cocok && <p className="line-clamp-2 text-xs text-muted">Cocok: {m.cocok}</p>}
                    {m.catatan && <p className="line-clamp-2 text-xs text-ink">{m.catatan}</p>}
                  </div>

                  <div className="flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
                    <span className="tabular-nums">
                      {histCount > 0 ? `${histCount} riwayat test print` : "Lihat detail"}
                    </span>
                    <span className="font-bold text-gold-700">Detail →</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div
          role="dialog"
          aria-modal
          aria-label={`Detail ${selected.kode}`}
          onClick={() => setSelectedSlug(null)}
          className="fixed inset-0 z-[2000] flex items-end justify-center overscroll-contain bg-black/70 p-0 pb-[env(safe-area-inset-bottom)] sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card max-h-[92vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-xl rounded-b-none p-4 sm:rounded-xl sm:p-6"
          >
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-line pb-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold tabular-nums">{selected.kode}</h2>
                  {selected.jenis && (
                    <span className="badge border-line bg-bg font-bold text-gold-700">{selected.jenis}</span>
                  )}
                </div>
                {selected.nama && <p className="mt-0.5 text-sm text-muted">{selected.nama}</p>}
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlug(null)}
                aria-label="Tutup detail"
                className="btn-ghost min-h-11 min-w-11 px-2.5"
              >
                <XIcon width={18} height={18} />
              </button>
            </div>

            <div className="space-y-5">
              {selected.fotoUrl && (
                <div className="overflow-hidden rounded-lg border border-line bg-bg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selected.fotoUrl}
                    alt={selected.nama ? `${selected.kode} — ${selected.nama}` : selected.kode}
                    width={800}
                    height={600}
                    className="max-h-80 w-full object-contain"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <DetailField label="Finish" value={selected.finish} />
                <DetailField label="Lebar" value={selected.lebar} tabular />
                <div className="sm:col-span-2">
                  <DetailField label="Cocok untuk" value={selected.cocok} />
                </div>
                {selected.catatan && (
                  <div className="sm:col-span-2">
                    <DetailField label="Catatan" value={selected.catatan} />
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-line pt-4">
                <h3 className="eyebrow tabular-nums">Riwayat test print ({selectedHistory.length})</h3>
                {selectedHistory.length === 0 ? (
                  <p className="text-xs text-muted">Belum ada catatan test print.</p>
                ) : (
                  <div className="divide-y divide-line rounded-lg border border-line">
                    {selectedHistory.map((r, i) => (
                      <div key={`${r.material}-${i}`} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                        <div className="space-y-0.5">
                          <div className="font-bold text-ink">
                            {r.tipe}
                            <span className="ml-2 font-normal text-muted tabular-nums">
                              {formatTanggalRiwayat(r.bulan, "bulan")}
                            </span>
                          </div>
                          {(r.varian || r.ukuran) && (
                            <div className="text-muted">
                              {[r.varian, r.ukuran].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </div>
                        <RiwayatHasilBadge hasil={r.hasil} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailField({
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
      <div className="eyebrow mb-0.5">{label}</div>
      <div className={`whitespace-pre-line break-words ${tabular ? "tabular-nums" : ""}`}>
        {value || <span className="text-muted">—</span>}
      </div>
    </div>
  );
}
