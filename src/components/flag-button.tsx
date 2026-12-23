"use client";

import { useState, useTransition } from "react";
import { flagItem, resolveFlag } from "@/actions/flags";
import { FlagIcon } from "@/components/icons";

// Alasan yang paling sering, supaya flag cukup satu-dua ketukan.
const REASONS: Record<"update" | "photo", string[]> = {
  photo: ["Salah project", "Salah kategori", "Foto buram / gelap", "Bukan foto proyek"],
  update: ["Catatan kurang jelas", "Salah tahap", "Salah project"],
};

const MENU_ITEM = "flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm hover:bg-bg";

/** Tombol flag untuk superuser: pilih alasan, lalu isian ditandai perlu diperbaiki pengisinya. */
export function FlagButton({
  type,
  id,
  label,
  up,
}: {
  type: "update" | "photo";
  id: string;
  /** Teks di samping ikon flag; tanpa label = tombol ikon saja. */
  label?: string;
  /** Menu membuka ke atas (dipakai di bagian bawah layar). */
  up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const send = (reason: string) => {
    setOpen(false);
    start(async () => {
      const r = await flagItem(type, id, reason);
      if (r.error) window.alert(r.error);
    });
  };

  return (
    <span className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        title="Tandai perlu diperbaiki"
        aria-label={label ? undefined : "Tandai perlu diperbaiki"}
        aria-expanded={open}
        disabled={pending}
        onClick={() => setOpen((o) => !o)}
        className={
          label
            ? "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 text-sm font-bold text-red-700 transition-colors duration-150 ease-out hover:bg-red-100"
            : "flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 ease-out hover:bg-bg hover:text-red-700 pointer-fine:h-8 pointer-fine:w-8"
        }
      >
        <FlagIcon width={16} height={16} />
        {label && (pending ? "…" : label)}
      </button>
      {open && (
        <div
          className={`card absolute right-0 z-10 w-56 p-1.5 text-left text-ink shadow-lg shadow-charcoal/10 ${
            up ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          <div className="eyebrow px-3 py-2">Apa yang salah?</div>
          {REASONS[type].map((r) => (
            <button key={r} type="button" className={MENU_ITEM} onClick={() => send(r)}>
              {r}
            </button>
          ))}
          <button
            type="button"
            className={`${MENU_ITEM} text-muted`}
            onClick={() => {
              const r = window.prompt("Apa yang perlu diperbaiki?");
              if (r?.trim()) send(r.trim());
              else setOpen(false);
            }}
          >
            Lainnya…
          </button>
        </div>
      )}
    </span>
  );
}

export function ResolveButton({ flagId, label = "Sudah diperbaiki" }: { flagId: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="btn-ghost shrink-0"
      onClick={(e) => {
        e.stopPropagation();
        start(() => resolveFlag(flagId));
      }}
    >
      {pending ? "…" : label}
    </button>
  );
}
