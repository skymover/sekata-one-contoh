"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlagButton } from "@/components/flag-button";
import { ChevronLeftIcon, ChevronRightIcon, FlagIcon, PencilIcon, XIcon } from "@/components/icons";
import { PhotoEditor, type PhotoEditContext } from "@/components/photo-editor";
import { CATEGORY_LABEL } from "@/lib/photo-category";
import type { PhotoView } from "@/lib/types";

export type PhotoFlag = { reason: string; assignee: string | null };

export function PhotoGrid({
  photos,
  tagLabels,
  projectNames,
  flags,
  edit,
  userId,
}: {
  photos: PhotoView[];
  tagLabels: Record<string, string>;
  projectNames?: Record<string, string>;
  /** Flag terbuka per foto: id foto → alasan & pengisi yang harus membetulkan. */
  flags?: Record<string, PhotoFlag>;
  /** Ada = boleh membetulkan foto (superuser semua foto, selain itu hanya foto yang di-flag ke dirinya). */
  edit?: PhotoEditContext;
  userId?: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  // Foto tetangga: dibuka kalau foto yang sedang dibuka pindah kategori/project setelah disimpan.
  const [fallbackId, setFallbackId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const close = useCallback(() => {
    setOpenId(null);
    if (window.location.hash.startsWith("#photo-")) history.replaceState(null, "", window.location.pathname);
  }, []);

  const idx = photos.findIndex((p) => p.id === openId);
  const open = idx >= 0 ? idx : openId ? photos.findIndex((p) => p.id === fallbackId) : -1;
  const current = open >= 0 ? photos[open] : null;
  const go = useCallback(
    (i: number) => {
      const p = photos[Math.max(0, Math.min(photos.length - 1, i))];
      setOpenId(p.id);
      setFallbackId(photos[i + 1]?.id ?? photos[i - 1]?.id ?? null);
    },
    [photos],
  );

  const flag = current ? flags?.[current.id] : undefined;
  const canFix = Boolean(edit && current && (edit.superuser || (flag && flag.assignee === userId)));

  // Link dari kotak "Perlu diperbaiki" (#photo-<id>) langsung membuka fotonya.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace("#photo-", "");
      const i = photosRef.current.findIndex((p) => p.id === id);
      if (i >= 0) {
        setOpenId(id);
        setFallbackId(photosRef.current[i + 1]?.id ?? photosRef.current[i - 1]?.id ?? null);
      }
    };
    const t = setTimeout(fromHash, 0);
    window.addEventListener("hashchange", fromHash);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", fromHash);
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      // Jangan pindah foto saat sedang mengetik di kotak cari / pilihan project.
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight" && open < photos.length - 1) go(open + 1);
      if (e.key === "ArrowLeft" && open > 0) go(open - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, open, close, go, photos.length]);

  if (photos.length === 0) {
    return <p className="card p-8 text-center text-sm text-muted">Belum ada foto.</p>;
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p, i) => (
          <button
            key={p.id}
            onClick={() => go(i)}
            id={`photo-${p.id}`}
            className={`group relative scroll-mt-20 overflow-hidden rounded-lg bg-line text-left ${
              flags?.[p.id] ? "ring-2 ring-red-500" : ""
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.thumbUrl}
              alt={p.caption ?? ""}
              loading="lazy"
              className="aspect-square w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
            />
            {p.tags.length > 0 && (
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-1 bg-gradient-to-t from-black/60 to-transparent p-2 pt-6">
                {p.tags.map((t) => (
                  <span key={t} className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] text-ink">
                    {tagLabels[t] ?? t}
                  </span>
                ))}
              </div>
            )}
            {p.category && (
              <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
                {CATEGORY_LABEL[p.category]}
              </span>
            )}
            {flags?.[p.id] ? (
              <span className="absolute top-2 right-2 rounded-full bg-red-600 p-1 text-white">
                <FlagIcon width={12} height={12} />
                <span className="sr-only">Perlu diperbaiki</span>
              </span>
            ) : (
              !p.tags_reviewed &&
              p.ai_status === "done" && (
                <span className="absolute top-2 right-2 rounded-full bg-gold-400 px-1.5 py-0.5 text-[10px] font-bold text-charcoal">
                  AI
                </span>
              )
            )}
          </button>
        ))}
      </div>

      {current && (
        <div
          className="on-dark fixed inset-0 z-[2000] flex flex-col overscroll-contain bg-black/90 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          onClick={close}
          role="dialog"
          aria-modal
          aria-label="Lihat foto"
        >
          <div className="flex items-center justify-between gap-2 p-3 text-sm text-white/80">
            <span className="tabular-nums">
              {open + 1} / {photos.length}
            </span>
            <span className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              {edit?.superuser && <FlagButton type="photo" id={current.id} label="Flag" />}
              {canFix && !flag && (
                <button
                  aria-pressed={editing}
                  onClick={() => setEditing((v) => !v)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 transition-colors duration-150 ease-out ${
                    editing ? "bg-white text-ink" : "hover:bg-white/10"
                  }`}
                >
                  <PencilIcon width={16} height={16} />
                  Edit
                </button>
              )}
              <button
                onClick={close}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 transition-colors duration-150 ease-out hover:bg-white/10"
              >
                Tutup
                <XIcon width={16} height={16} />
              </button>
            </span>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={current.caption ?? ""}
              className="max-h-full max-w-full object-contain"
              onClick={(e) => e.stopPropagation()}
            />
            {open > 0 && (
              <button
                className="absolute left-2 flex h-12 w-12 items-center justify-center rounded-full bg-black/40 text-white transition-colors duration-150 ease-out hover:bg-white/20"
                onClick={(e) => {
                  e.stopPropagation();
                  go(open - 1);
                }}
                aria-label="Sebelumnya"
              >
                <ChevronLeftIcon width={24} height={24} />
              </button>
            )}
            {open < photos.length - 1 && (
              <button
                className="absolute right-2 flex h-12 w-12 items-center justify-center rounded-full bg-black/40 text-white transition-colors duration-150 ease-out hover:bg-white/20"
                onClick={(e) => {
                  e.stopPropagation();
                  go(open + 1);
                }}
                aria-label="Berikutnya"
              >
                <ChevronRightIcon width={24} height={24} />
              </button>
            )}
          </div>
          <div
            className="max-h-[50vh] space-y-2 overflow-y-auto p-4 text-sm text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Foto yang di-flag langsung menampilkan panel perbaikan. */}
            {canFix && (editing || flag) ? (
              <div className="mx-auto max-w-2xl">
                <PhotoEditor key={current.id} photo={current} ctx={edit!} flagReason={flag?.reason} />
              </div>
            ) : (
              flag && (
                <p className="flex items-center gap-1.5 text-red-300">
                  <FlagIcon width={16} height={16} />
                  {flag.reason}
                </p>
              )
            )}
            {current.caption && <p>{current.caption}</p>}
            <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
              {projectNames && (
                <Link
                  href={`/projects/${current.project_id}`}
                  className="tap text-sm text-white underline underline-offset-4"
                >
                  {projectNames[current.project_id] ?? "Project"}
                </Link>
              )}
              {current.category && (
                <span className="rounded-full bg-white/20 px-2 py-0.5">{CATEGORY_LABEL[current.category]}</span>
              )}
              {current.taken_at && (
                <span>{new Date(current.taken_at).toLocaleDateString("id-ID", { dateStyle: "medium" })}</span>
              )}
              {current.tags.map((t) => (
                <span key={t} className="rounded-full border border-white/30 px-2 py-0.5">
                  {tagLabels[t] ?? t}
                </span>
              ))}
              {!current.tags_reviewed && current.tags.length > 0 && <span>(saran AI, belum direview)</span>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
