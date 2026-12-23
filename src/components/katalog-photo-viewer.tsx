"use client";

import { useEffect, useState } from "react";
import { XIcon } from "@/components/icons";

export function KatalogPhotoViewer({
  thumbUrl,
  fotoUrl,
  alt,
}: {
  thumbUrl: string | null;
  fotoUrl: string | null;
  alt: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const src = fotoUrl ?? thumbUrl;
  if (!src) {
    return (
      <div className="card flex aspect-[4/3] items-center justify-center bg-bg text-sm text-muted">
        Belum ada foto material
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Perbesar foto ${alt}`}
        className="card group block w-full overflow-hidden text-left"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          width={800}
          height={600}
          className="aspect-[4/3] w-full bg-bg object-cover transition-transform duration-200 ease-out group-hover:scale-[1.02]"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal
          aria-label={`Foto ${alt}`}
          onClick={() => setOpen(false)}
          className="on-dark fixed inset-0 z-[2000] flex flex-col overscroll-contain bg-black/90 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="flex items-center justify-between gap-2 p-3 text-sm text-white/85">
            <span className="min-w-0 truncate">{alt}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 transition-colors duration-150 ease-out hover:bg-white/10"
            >
              Tutup
              <XIcon width={16} height={16} />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center px-2 pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={fotoUrl ?? src}
              alt={alt}
              onClick={(e) => e.stopPropagation()}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
