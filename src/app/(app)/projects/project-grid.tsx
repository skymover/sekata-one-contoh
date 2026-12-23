"use client";

import Link from "next/link";
import { useState } from "react";
import { ProgressBar, StatusBadge } from "@/components/status-badge";
import { matchesQuery } from "@/lib/search";
import { itemNames, stageLabel } from "@/lib/stages";
import type { Project } from "@/lib/types";

export type GridItem = {
  project: Project;
  coverUrl: string | null;
  photoCount: number;
  search: string;
};

export function ProjectGrid({ items, initialQuery }: { items: GridItem[]; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const shown = items.filter((i) => matchesQuery(i.search, query));

  return (
    <div className="space-y-4">
      <input
        type="search"
        aria-label="Cari project"
        className="input max-w-xl"
        placeholder="Cari nama, lokasi, tag desain (mis. kids), jenis item (mis. custom)…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          // Simpan di URL supaya hasil pencarian bisa dibagikan.
          const url = new URL(window.location.href);
          if (e.target.value) url.searchParams.set("q", e.target.value);
          else url.searchParams.delete("q");
          window.history.replaceState(null, "", url);
        }}
      />
      {query && (
        <p className="text-xs text-muted tabular-nums">
          {shown.length} dari {items.length} project cocok dengan “{query}”
        </p>
      )}
      {shown.length === 0 ? (
        <p className="card p-8 text-center text-sm text-muted">
          {items.length === 0 ? "Belum ada project." : "Tidak ada project yang cocok."}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ project: p, coverUrl, photoCount }) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="card overflow-hidden transition-colors duration-150 ease-out hover:border-gold-400"
            >
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverUrl} alt="" className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center bg-bg text-xs text-muted">Belum ada foto</div>
              )}
              <div className="space-y-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold">{p.name}</div>
                    <div className="truncate text-xs text-muted">
                      {[p.city, p.client_name, `${photoCount} foto`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                {p.status !== "done" && <ProgressBar value={p.progress} />}
                {(itemNames(p).length > 0 || p.stage) && (
                  <div className="truncate text-xs">
                    {[itemNames(p).join(" + "), p.status !== "done" && p.stage && stageLabel(p.stage, undefined, p.stage_partial)]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                )}
                {(p.quo_no || p.ro_no) && (
                  <div className="truncate text-xs text-muted tabular-nums">
                    {[p.quo_no, p.ro_no].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
