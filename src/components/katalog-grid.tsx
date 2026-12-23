"use client";

import Link from "next/link";
import { useState } from "react";
import { PerluDicekBadge } from "@/components/katalog-badges";
import { JENIS_MATERIAL, type JenisMaterial } from "@/lib/katalog";
import { matchesQuery, normalize } from "@/lib/search";
import type { MaterialView } from "@/lib/types";

function buildSearchText(m: MaterialView): string {
  return normalize([m.kode, m.nama, m.catatan, m.jenis, m.finish].filter(Boolean).join(" "));
}

function buildUrl(q: string, jenis: JenisMaterial | null, semua: boolean): string {
  const sp = new URLSearchParams();
  if (q.trim()) sp.set("q", q.trim());
  if (jenis) sp.set("jenis", jenis);
  if (semua) sp.set("semua", "1");
  const qs = sp.toString();
  return qs ? `/katalog?${qs}` : "/katalog";
}

export function KatalogGrid({
  materials,
  initialQuery,
  initialJenis,
  isAdmin,
  showAll,
}: {
  materials: MaterialView[];
  initialQuery: string;
  initialJenis: JenisMaterial | null;
  isAdmin: boolean;
  showAll: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [jenis, setJenis] = useState<JenisMaterial | null>(initialJenis);

  function syncUrl(nextQuery: string, nextJenis: JenisMaterial | null) {
    window.history.replaceState(null, "", buildUrl(nextQuery, nextJenis, isAdmin && showAll));
  }

  const shown = materials.filter((m) => {
    if (jenis && m.jenis !== jenis) return false;
    if (query.trim() && !matchesQuery(buildSearchText(m), query)) return false;
    return true;
  });

  if (materials.length === 0) {
    return (
      <div className="card space-y-3 p-8 text-center">
        <p className="text-sm text-muted">Katalog masih kosong. Data dari artifact lama akan diimpor.</p>
        <div className="flex flex-wrap justify-center gap-2">
          {isAdmin && !showAll && (
            <Link href={buildUrl(query, jenis, true)} className="btn-ghost">
              Tampilkan material nonaktif
            </Link>
          )}
          {isAdmin && (
            <Link href="/katalog/baru" className="btn-primary">
              + Material baru
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Cari material"
          className="input max-w-xl flex-1"
          placeholder="Cari kode, nama, atau catatan material…"
          value={query}
          onChange={(e) => {
            const v = e.target.value;
            setQuery(v);
            syncUrl(v, jenis);
          }}
        />
        {isAdmin && (
          <Link
            href={buildUrl(query, jenis, !showAll)}
            className={`chip shrink-0 ${showAll ? "border-charcoal bg-charcoal text-white" : "hover:bg-bg"}`}
          >
            {showAll ? "Termasuk nonaktif" : "Aktif saja"}
          </Link>
        )}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
        <button
          type="button"
          onClick={() => {
            setJenis(null);
            syncUrl(query, null);
          }}
          aria-pressed={jenis === null}
          className={`chip shrink-0 focus-visible:-outline-offset-2 ${
            jenis === null ? "border-ink bg-ink text-bg" : "hover:bg-bg"
          }`}
        >
          Semua jenis
        </button>
        {JENIS_MATERIAL.map((j) => {
          const active = jenis === j;
          return (
            <button
              key={j}
              type="button"
              onClick={() => {
                const next = active ? null : j;
                setJenis(next);
                syncUrl(query, next);
              }}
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

      {(query.trim() || jenis) && (
        <p className="text-xs text-muted tabular-nums">
          Menampilkan {shown.length} dari {materials.length} material
          {jenis ? ` · ${jenis}` : ""}
          {query.trim() ? ` · “${query.trim()}”` : ""}
        </p>
      )}

      {shown.length === 0 ? (
        <div className="card space-y-3 p-8 text-center">
          <p className="text-sm text-muted">Tidak ada material yang cocok dengan pencarian atau filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setJenis(null);
              syncUrl("", null);
            }}
            className="btn-ghost"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((m) => (
            <Link
              key={m.id}
              href={`/katalog/${m.slug}`}
              className="card flex flex-col overflow-hidden transition-colors duration-150 ease-out hover:border-gold-400"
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
                <div className="flex aspect-[4/3] items-center justify-center bg-bg text-xs text-muted">
                  Belum ada foto
                </div>
              )}

              <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-1.5">
                    <span className="font-bold tracking-wide text-ink tabular-nums">{m.kode}</span>
                    <div className="flex flex-wrap items-center gap-1">
                      {!m.aktif && <span className="badge border-line bg-bg text-muted">Nonaktif</span>}
                      <PerluDicekBadge cek={m.cek} />
                    </div>
                  </div>
                  {m.nama && <div className="line-clamp-2 text-sm text-ink">{m.nama}</div>}
                </div>

                <div className="flex flex-wrap gap-x-2 gap-y-1 border-t border-line pt-2 text-xs text-muted">
                  {m.jenis && <span className="font-bold text-gold-700">{m.jenis}</span>}
                  {m.finish && <span>{m.finish}</span>}
                  {m.lebar && <span className="tabular-nums">Lebar {m.lebar}</span>}
                  {!m.jenis && !m.finish && !m.lebar && <span>Detail lengkap →</span>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
