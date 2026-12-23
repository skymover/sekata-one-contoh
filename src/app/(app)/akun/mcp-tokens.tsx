"use client";

import { useState, useTransition } from "react";
import { createAgentToken, revokeAgentToken } from "@/actions/agent";
import { agentTokenStatus } from "@/lib/agent/helpers";
import { formatTanggalWIB } from "@/lib/katalog";
import type { AgentTokenItem } from "@/lib/types";

function tokenBadge(item: AgentTokenItem, nowMs: number): { label: string; badge: string; dot: string } {
  const status = agentTokenStatus(item, nowMs);
  if (status === "dicabut") {
    return { label: "Dicabut", badge: "border-red-300 bg-red-50", dot: "bg-red-600" };
  }
  if (status === "kedaluwarsa") {
    return { label: "Kedaluwarsa", badge: "border-pending/40 bg-pending/10", dot: "bg-pending" };
  }
  return { label: "Aktif", badge: "border-done/30 bg-done/10", dot: "bg-done" };
}

export function McpTokensSection({
  tokens,
  defaultExpiresAt,
  nowMs,
}: {
  tokens: AgentTokenItem[];
  defaultExpiresAt: string;
  nowMs: number;
}) {
  const [label, setLabel] = useState("");
  const [expiresAt, setExpiresAt] = useState(defaultExpiresAt);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [copiedKey, setCopiedKey] = useState<"token" | "cli" | "desktop" | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setCreatedToken(null);
    setCopiedKey(null);

    start(async () => {
      const res = await createAgentToken({ label, expiresAt });
      if (res.error || !res.token) {
        setFeedback({ type: "error", text: res.error ?? "Gagal membuat token." });
        return;
      }
      setOrigin(window.location.origin);
      setCreatedToken(res.token);
      setLabel("");
      setExpiresAt(defaultExpiresAt);
      setFeedback({ type: "ok", text: "Token MCP berhasil dibuat." });
    });
  }

  async function copyText(key: "token" | "cli" | "desktop", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
    } catch {
      setFeedback({ type: "error", text: "Gagal menyalin otomatis. Salin teks secara manual." });
    }
  }

  function handleRevoke(item: AgentTokenItem) {
    if (!window.confirm(`Cabut token "${item.label}"? Klien MCP dengan token ini tidak bisa mengakses Hub lagi.`)) {
      return;
    }
    setFeedback(null);
    start(async () => {
      const res = await revokeAgentToken(item.id);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "ok", text: `Token "${item.label}" dicabut.` });
      }
    });
  }

  const endpointUrl = `${origin || "https://hub.sekataliving.co.id"}/api/mcp`;
  const cliCommand = createdToken
    ? `claude mcp add --transport http sekata ${endpointUrl} --header "Authorization: Bearer ${createdToken}"`
    : "";
  const desktopConfig = createdToken
    ? JSON.stringify(
        {
          mcpServers: {
            sekata: {
              command: "npx",
              args: [
                "-y",
                "mcp-remote",
                endpointUrl,
                "--header",
                `Authorization: Bearer ${createdToken}`,
              ],
            },
          },
        },
        null,
        2,
      )
    : "";

  return (
    <section className="space-y-4">
      <div>
        <h2 className="section-title mb-2">Asisten Claude (MCP)</h2>
        <p className="text-sm text-pretty text-muted">
          Hubungkan Claude Code atau Claude Desktop ke Sekata One sebagai server MCP baca-saja. Akses data otomatis mengikuti peran akun Anda.
        </p>
      </div>

      <form onSubmit={handleCreate} className="card space-y-4 p-4">
        <div className="eyebrow">Buat token</div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="mcp-label">
              Label perangkat / klien *
            </label>
            <input
              id="mcp-label"
              name="label"
              type="text"
              required
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              className="input"
              placeholder="Contoh: Claude Code laptop…"
              value={label}
              disabled={pending}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="mcp-expires">
              Kedaluwarsa (opsional)
            </label>
            <input
              id="mcp-expires"
              name="expiresAt"
              type="date"
              className="input tabular-nums"
              value={expiresAt}
              disabled={pending}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">Default 90 hari. Kosongkan tanggal untuk tanpa batas.</p>
          <button type="submit" disabled={pending || !label.trim()} className="btn-primary">
            {pending ? "Membuat…" : "Buat token"}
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

      {createdToken && (
        <div className="card space-y-4 border-gold-600 bg-bg p-4">
          <p className="text-sm font-bold text-ink">
            Salin token ini sekarang — hanya ditampilkan SATU KALI dan tidak dapat dilihat lagi.
          </p>

          <div className="space-y-1.5">
            <label className="label mb-0" htmlFor="mcp-created-token">
              Token Bearer
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="mcp-created-token"
                type="text"
                readOnly
                translate="no"
                spellCheck={false}
                value={createdToken}
                onFocus={(e) => e.currentTarget.select()}
                className="input flex-1 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => copyText("token", createdToken)}
                className="btn-accent shrink-0"
              >
                {copiedKey === "token" ? "Tersalin!" : "Salin token"}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink">Perintah Claude Code</span>
              <button
                type="button"
                onClick={() => copyText("cli", cliCommand)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                {copiedKey === "cli" ? "Tersalin!" : "Salin perintah"}
              </button>
            </div>
            <pre
              translate="no"
              className="overflow-x-auto rounded-lg border border-line bg-card p-3 font-mono text-xs break-all whitespace-pre-wrap text-ink"
            >
              {cliCommand}
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink">Contoh config Claude Desktop</span>
              <button
                type="button"
                onClick={() => copyText("desktop", desktopConfig)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                {copiedKey === "desktop" ? "Tersalin!" : "Salin config"}
              </button>
            </div>
            <pre
              translate="no"
              className="overflow-x-auto rounded-lg border border-line bg-card p-3 font-mono text-xs whitespace-pre text-ink"
            >
              {desktopConfig}
            </pre>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="eyebrow tabular-nums">Daftar token ({tokens.length})</div>
        {tokens.length === 0 ? (
          <p className="card p-6 text-center text-sm text-muted">Belum ada token MCP yang dibuat.</p>
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            {tokens.map((t) => {
              const st = tokenBadge(t, nowMs);
              return (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold break-words">{t.label}</span>
                      <span className={`badge text-ink ${st.badge}`}>
                        <span aria-hidden className={`h-2 w-2 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted tabular-nums">
                      <span>Dibuat: {formatTanggalWIB(t.created_at)}</span>
                      <span>
                        Terakhir dipakai: {t.last_used_at ? formatTanggalWIB(t.last_used_at) : "Belum pernah"}
                      </span>
                      <span>
                        Kedaluwarsa: {t.expires_at ? formatTanggalWIB(t.expires_at) : "Tanpa batas"}
                      </span>
                      {t.revoked_at && <span>Dicabut: {formatTanggalWIB(t.revoked_at)}</span>}
                    </div>
                  </div>

                  {!t.revoked_at && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => handleRevoke(t)}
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
      </div>
    </section>
  );
}
