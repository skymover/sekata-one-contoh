"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "@/components/icons";
import type { SurveyPhotoView } from "@/lib/types";

export type SurveyPhotoItem = SurveyPhotoView & { bidangNama: string };

/** Grid thumbnail foto survey per bidang + lightbox layar penuh. */
export function SurveyPhotoViewer({
  groups,
}: {
  groups: { bidangId: string; bidangNama: string; photos: SurveyPhotoView[] }[];
}) {
  const flat = useMemo<SurveyPhotoItem[]>(
    () => groups.flatMap((g) => g.photos.map((p) => ({ ...p, bidangNama: g.bidangNama }))),
    [groups],
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const open = flat.findIndex((p) => p.id === openId);
  const current = open >= 0 ? flat[open] : null;

  function close() {
    setOpenId(null);
  }

  function go(idx: number) {
    if (flat.length === 0) return;
    const p = flat[Math.max(0, Math.min(flat.length - 1, idx))];
    setOpenId(p.id);
  }

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
      if (e.key === "ArrowRight" && open < flat.length - 1) {
        setOpenId(flat[open + 1].id);
      }
      if (e.key === "ArrowLeft" && open > 0) {
        setOpenId(flat[open - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, open, flat]);

  if (flat.length === 0) {
    return <p className="card p-6 text-center text-sm text-muted">Belum ada foto survey.</p>;
  }

  return (
    <>
      <div className="space-y-4">
        {groups
          .filter((g) => g.photos.length > 0)
          .map((g) => (
            <div key={g.bidangId} className="space-y-2">
              <h3 className="text-sm font-bold">
                {g.bidangNama}{" "}
                <span className="font-normal text-muted tabular-nums">({g.photos.length})</span>
              </h3>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                {g.photos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setOpenId(p.id)}
                    aria-label={`Buka foto ${g.bidangNama}`}
                    className="group overflow-hidden rounded-lg border border-line bg-line text-left"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.thumbUrl}
                      alt={`Foto ${g.bidangNama}`}
                      width={p.width ?? 480}
                      height={p.height ?? 480}
                      loading="lazy"
                      className="aspect-square w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                    />
                  </button>
                ))}
              </div>
            </div>
          ))}
      </div>

      {current && (
        <div
          className="on-dark fixed inset-0 z-[2000] flex flex-col overscroll-contain bg-black/90 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          onClick={close}
          role="dialog"
          aria-modal
          aria-label="Lihat foto survey"
        >
          <div className="flex items-center justify-between gap-2 p-3 text-sm text-white/85">
            <span className="min-w-0 truncate tabular-nums">
              {open + 1} / {flat.length} · {current.bidangNama}
            </span>
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 transition-colors duration-150 ease-out hover:bg-white/10"
            >
              Tutup
              <XIcon width={16} height={16} />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={`Foto ${current.bidangNama}`}
              onClick={(e) => e.stopPropagation()}
              className="max-h-full max-w-full object-contain"
            />
            {open > 0 && (
              <button
                type="button"
                aria-label="Foto sebelumnya"
                onClick={(e) => {
                  e.stopPropagation();
                  go(open - 1);
                }}
                className="absolute left-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white transition-colors duration-150 ease-out hover:bg-black/80"
              >
                <ChevronLeftIcon width={20} height={20} />
              </button>
            )}
            {open < flat.length - 1 && (
              <button
                type="button"
                aria-label="Foto berikutnya"
                onClick={(e) => {
                  e.stopPropagation();
                  go(open + 1);
                }}
                className="absolute right-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white transition-colors duration-150 ease-out hover:bg-black/80"
              >
                <ChevronRightIcon width={20} height={20} />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
