"use client";

import { useState, useTransition } from "react";
import { editUpdate } from "@/actions/projects";
import { PencilIcon } from "@/components/icons";
import { PartialToggle } from "@/components/partial-toggle";

/** Tahap yang bisa dipilih saat edit (versi polos dari Stage, aman dikirim ke client). */
export type StageOption = {
  key: string;
  label: string;
  partial: boolean;
  /** Label tanggal ETA, kalau tahap ini punya ETA. */
  eta: string | null;
  plan: boolean;
};

/**
 * Catatan satu update. Pengirim/superuser bisa mengedit tahap (judul), Beres/Sebagian,
 * tanggal ETA/rencana pasang, dan catatan.
 */
export function UpdateNote({
  id,
  note,
  stage,
  partial,
  eta,
  confirmed,
  stages,
  canEdit,
}: {
  id: string;
  note: string;
  stage: string | null;
  partial: boolean;
  eta: string | null;
  confirmed: boolean;
  /** Pilihan tahap; null = update tagihan, tahapnya tidak bisa diubah. */
  stages: StageOption[] | null;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ note, stage: stage ?? "", partial, eta: eta ?? "", confirmed });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Catatan yang baru disimpan tampil langsung sampai data halaman ter-refresh.
  const [saved, setSaved] = useState<string | null>(null);
  const [seenNote, setSeenNote] = useState(note);
  if (note !== seenNote) {
    setSeenNote(note);
    setSaved(null);
  }
  const shown = saved ?? note;

  if (!open)
    return (
      <>
        {shown && <p className="mt-0.5 whitespace-pre-line">{shown}</p>}
        {canEdit && (
          <button
            type="button"
            className="link tap gap-1 text-sm"
            onClick={() => {
              setDraft({ note: shown, stage: stage ?? "", partial, eta: eta ?? "", confirmed });
              setError(null);
              setOpen(true);
            }}
          >
            <PencilIcon width={14} height={14} />
            Edit
          </button>
        )}
      </>
    );

  const picked = stages?.find((s) => s.key === draft.stage);
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));

  return (
    <div className="mt-2 space-y-2">
      {stages && (
        <select
          aria-label="Tahap"
          className="input"
          value={draft.stage}
          onChange={(e) => set({ stage: e.target.value, partial: false })}
        >
          <option value="">Hanya catatan (tanpa tahap)</option>
          {stages.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      )}
      {picked?.partial && <PartialToggle value={draft.partial} onChange={(p) => set({ partial: p })} />}
      {(picked?.eta || picked?.plan) && (
        <div className="space-y-1.5">
          <label className="block">
            <span className="label">{picked.plan ? "Rencana pasang" : picked.eta}</span>
            <input type="date" className="input" value={draft.eta} onChange={(e) => set({ eta: e.target.value })} />
          </label>
          {picked.plan && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={draft.confirmed}
                onChange={(e) => set({ confirmed: e.target.checked })}
              />{" "}
              Jadwal sudah pasti
            </label>
          )}
        </div>
      )}
      <textarea
        aria-label="Edit catatan"
        className="input"
        rows={3}
        value={draft.note}
        onChange={(e) => set({ note: e.target.value })}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await editUpdate({
                id,
                note: draft.note,
                stage: draft.stage || null,
                partial: draft.partial,
                date: draft.eta || null,
                confirmed: draft.confirmed,
              });
              if (r?.error) return setError(r.error);
              setSaved(draft.note.trim());
              setOpen(false);
            })
          }
        >
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
        <button type="button" className="btn-ghost" disabled={pending} onClick={() => setOpen(false)}>
          Batal
        </button>
        {error && (
          <span role="alert" className="text-sm text-red-700">
            {error}
          </span>
        )}
      </div>
    </div>
  );
}
