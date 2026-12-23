"use client";

import { useState, useTransition } from "react";
import { createKatalogLink, revokeKatalogLink } from "@/actions/katalog";
import { formatTanggalWIB } from "@/lib/katalog";
import type { KatalogLinkItem } from "@/lib/types";

function linkStatus(l: KatalogLinkItem): { label: string; badge: string; dot: string } {
  if (l.revoked_at) {
    return { label: "Dicabut", badge: "border-red-300 bg-red-50", dot: "bg-red-600" };
  }
  if (l.expires_at && new Date(l.expires_at).getTime() <= Date.now()) {
    return { label: "Kedaluwarsa", badge: "border-pending/40 bg-pending/10", dot: "bg-pending" };
  }
  return { label: "Aktif", badge: "border-done/30 bg-done/10", dot: "bg-done" };
}

export function KatalogLinksManager({ links }: { links: KatalogLinkItem[] }) {
  const [label, setLabel] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setCreatedUrl(null);
    setCopied(false);

    start(async () => {
      const res = await createKatalogLink({ label, expiresAt });
      if (res.error || !res.token) {
        setFeedback({ type: "error", text: res.error ?? "Gagal membuat link." });
        return;
      }
      const fullUrl = `${window.location.origin}/k/${res.token}`;
      setCreatedUrl(fullUrl);
      setLabel("");
      setExpiresAt("");
      setFeedback({ type: "ok", text: "Link klien berhasil dibuat." });
    });
  }

  async function copyUrl() {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
    } catch {
      setFeedback({ type: "error", text: "Gagal menyalin otomatis. Salin URL secara manual." });
    }
  }

  function handleRevoke(link: KatalogLinkItem) {
    if (!window.confirm(`Cabut link "${link.label}"? Klien tidak akan bisa membuka link ini lagi.`)) return;
    setFeedback(null);
    start(async () => {
      const res = await revokeKatalogLink(link.id);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "ok", text: `Link "${link.label}" dicabut.` });
      }
    });
  }

  return (
    <div className="space-y-8">
      <form onSubmit={handleCreate} className="card space-y-4 p-4">
        <h2 className="eyebrow">Buat link klien baru</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="kl-label">
              Label / penerima *
            </label>
            <input
              id="kl-label"
              name="label"
              type="text"
              required
              autoComplete="off"
              className="input"
              placeholder="Contoh: Showroom tablet, Klien Bpk X…"
              value={label}
              disabled={pending}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>

          <div>
            <label className="label" htmlFor="kl-expires">
              Kedaluwarsa (opsional)
            </label>
            <input
              id="kl-expires"
              name="expiresAt"
              type="date"
              className="input tabular-nums"
              value={expiresAt}
              disabled={pending}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={pending || !label.trim()} className="btn-primary">
            {pending ? "Membuat…" : "Buat link"}
          </button>
        </div>
      </form>

      {feedback && (
        <p
          aria-live="polite"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-done/30 bg-done/10 text-ink"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {createdUrl && (
        <div className="card space-y-3 border-gold-600 bg-bg p-4">
          <div className="text-sm font-bold text-ink">
            Salin link ini sekarang — token hanya ditampilkan SATU KALI dan tidak bisa dilihat lagi.
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              readOnly
              aria-label="URL link klien"
              value={createdUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="input flex-1 font-mono text-sm"
            />
            <button type="button" onClick={copyUrl} className="btn-accent shrink-0">
              {copied ? "Tersalin!" : "Salin link"}
            </button>
          </div>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="section-title mb-0 tabular-nums">Daftar link klien ({links.length})</h2>
        {links.length === 0 ? (
          <p className="card p-6 text-center text-sm text-muted">Belum ada link klien yang dibuat.</p>
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            {links.map((l) => {
              const st = linkStatus(l);
              return (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{l.label}</span>
                      <span className={`badge text-ink ${st.badge}`}>
                        <span aria-hidden className={`h-2 w-2 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted tabular-nums">
                      <span>Dibuat: {formatTanggalWIB(l.created_at)}</span>
                      <span>
                        Kedaluwarsa: {l.expires_at ? formatTanggalWIB(l.expires_at) : "Tanpa batas"}
                      </span>
                      <span>
                        Terakhir dipakai: {l.last_used_at ? formatTanggalWIB(l.last_used_at) : "Belum pernah"}
                      </span>
                      {l.revoked_at && <span>Dicabut: {formatTanggalWIB(l.revoked_at)}</span>}
                    </div>
                  </div>

                  {!l.revoked_at && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => handleRevoke(l)}
                      className="btn-ghost text-red-700"
                    >
                      Cabut
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
