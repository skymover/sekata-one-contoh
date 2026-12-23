"use client";

import { useState, useTransition } from "react";
import { postBatchUpdate } from "@/actions/projects";
import { BILLING, BILLING_LABEL } from "@/lib/roles";
import { matchesQuery } from "@/lib/search";
import { BoxIcon, ReceiptIcon } from "@/components/icons";
import { PartialToggle } from "@/components/partial-toggle";
import { stageLabel } from "@/lib/stages";

type Row = {
  id: string;
  name: string;
  city: string | null;
  stage: string | null;
  stage_partial: boolean;
  billing: string | null;
  done: boolean;
  search: string;
};

export function BatchForm({ projects }: { projects: Row[] }) {
  const [kind, setKind] = useState<"ready" | "billing">("ready");
  const [billing, setBilling] = useState("");
  const [partial, setPartial] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  // Barang ready hanya relevan untuk project yang belum selesai.
  const rows = projects.filter((p) => (kind === "ready" ? !p.done : true));
  const shown = rows.filter((p) => matchesQuery(p.search, query));
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["ready", BoxIcon, "Barang ready di kantor"],
            ["billing", ReceiptIcon, "Status tagihan"],
          ] as const
        ).map(([k, Icon, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              setSelected([]);
              setMsg(null);
            }}
            className={`card flex min-h-11 items-center justify-center gap-2 p-3 text-sm font-bold transition-colors duration-150 ease-out ${
              kind === k ? "border-accent bg-accent text-accent-ink" : "hover:bg-bg"
            }`}
          >
            <Icon width={18} height={18} className="shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {kind === "ready" && <PartialToggle value={partial} onChange={setPartial} />}

      {kind === "billing" && (
        <div className="flex flex-wrap gap-2">
          {BILLING.map((b) => (
            <button
              key={b.key}
              type="button"
              aria-pressed={billing === b.key}
              onClick={() => setBilling(b.key)}
              className={`chip ${billing === b.key ? "border-accent bg-accent text-accent-ink" : "hover:bg-bg"}`}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}

      <div className="card divide-y divide-line">
        <div className="p-3">
          <input
            type="search"
            className="input"
            aria-label="Cari project"
            placeholder="Cari project: nama, lokasi, tag desain, jenis item…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {shown.length === 0 && <p className="p-4 text-sm text-muted">Tidak ada project.</p>}
        {shown.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-3 p-3 text-sm hover:bg-bg">
            <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{p.name}</span>
              <span className="block truncate text-xs text-muted">
                {[
                  p.city,
                  kind === "ready" ? p.stage && stageLabel(p.stage, undefined, p.stage_partial) : `Tagihan: ${BILLING_LABEL[p.billing ?? ""] ?? "—"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </label>
        ))}
      </div>

      <input
        className="input"
        aria-label="Catatan"
        placeholder={kind === "ready" ? (partial ? "Yang sudah datang, mis. 3 dari 5 roll" : "Catatan (opsional), mis. batch PO 12/10") : "Catatan (opsional), mis. Termin 2, INV/..."}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex items-center gap-3">
        <button
          className="btn-primary"
          disabled={pending || selected.length === 0 || (kind === "billing" && !billing)}
          onClick={() =>
            start(async () => {
              const r = await postBatchUpdate({ projectIds: selected, kind, billing, partial, note });
              setMsg(r ?? null);
              if (!r?.error) {
                setSelected([]);
                setNote("");
                setPartial(false);
              }
            })
          }
        >
          {pending ? "Menyimpan…" : `Update ${selected.length} project`}
        </button>
        {msg?.error && (
          <span role="alert" className="text-sm text-red-700">
            {msg.error}
          </span>
        )}
        {msg?.ok && <span className="text-sm text-done">{msg.ok}</span>}
      </div>
    </div>
  );
}
