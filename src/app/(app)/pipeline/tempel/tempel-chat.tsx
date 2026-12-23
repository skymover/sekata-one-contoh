"use client";

import { useState, useTransition } from "react";
import { ekstrakLead } from "@/actions/leads";
import {
  AI_OFF_MESSAGE,
  CALON_KLIEN,
  INTERESTS,
  MAX_CHAT,
  PICS,
  PIPELINE_COLUMNS,
  SOURCES,
  SOURCE_LABEL,
  emptyLead,
  leadWarnings,
  pipelineRow,
  toTsv,
  type CalonKlien,
  type Interest,
  type LeadDraft,
  type Pic,
  type Source,
} from "@/lib/lead";

const CALON_LABEL: Record<CalonKlien, string> = { ya: "Ya", tidak: "Bukan", ragu: "Ragu" };
const TGL_DARI: Record<LeadDraft["tglDari"], string | null> = {
  chat: "Terisi dari tanggal chat pertama.",
  ai: "Terisi dari isi chat (AI).",
  hari_ini: "Chat tanpa tanggal, terisi hari ini.",
  manual: null,
};
const PLACEHOLDER = `[29/10/26 10.12] Ibu Sari: Halo, mau tanya wallpaper untuk kamar anak
[29/10/26 10.15] Raka Sekata: Halo Bu Sari, ukuran dindingnya berapa?`;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Halaman bukan https (mis. buka lewat IP lokal di HP) atau izin ditolak: pakai cara lama.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      ta.remove();
    }
  }
}

export function TempelChat({
  today,
  defaultPic,
  aiLabel,
}: {
  today: string;
  defaultPic: Pic | "";
  /** null = AI nonaktif (tanpa API key). */
  aiLabel: string | null;
}) {
  const [chat, setChat] = useState("");
  const [lead, setLead] = useState<LeadDraft>(() => emptyLead(today));
  const [pic, setPic] = useState<Pic | "">(defaultPic);
  const [fromAi, setFromAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "gagal" | null>(null);
  const [pending, start] = useTransition();

  function set<K extends keyof LeadDraft>(key: K, value: LeadDraft[K]) {
    setLead((l) => ({ ...l, [key]: value }));
    setCopied(null);
  }

  function ekstrak() {
    setError(null);
    start(async () => {
      try {
        const res = await ekstrakLead(chat);
        if (!res.lead) {
          setError(res.error ?? "AI tidak memberi hasil.");
          return;
        }
        setLead(res.lead);
        setFromAi(true);
        setCopied(null);
      } catch {
        setError("Gagal menghubungi server. Coba lagi.");
      }
    });
  }

  function reset() {
    setChat("");
    setLead(emptyLead(today));
    setPic(defaultPic);
    setFromAi(false);
    setError(null);
    setCopied(null);
  }

  const cells = pipelineRow(lead, pic);
  const warnings = leadWarnings(lead, pic);

  return (
    <div className="space-y-8">
      <section className="card space-y-3 p-4">
        <h2 className="text-sm font-bold">1. Tempel chat</h2>
        {!aiLabel && (
          <p className="rounded-lg border border-pending/40 bg-pending/5 px-3 py-2 text-sm text-pending-ink">
            {AI_OFF_MESSAGE}. Form di bawah tetap bisa diisi manual.
          </p>
        )}
        <div>
          <div className="flex items-end justify-between gap-2">
            <label className="label" htmlFor="chat">
              Chat WhatsApp
            </label>
            <span className={`mb-1.5 text-xs tabular-nums ${chat.length >= MAX_CHAT ? "text-red-700" : "text-muted"}`}>
              {chat.length.toLocaleString("id-ID")} / {MAX_CHAT.toLocaleString("id-ID")}
            </span>
          </div>
          <textarea
            id="chat"
            rows={8}
            maxLength={MAX_CHAT}
            className="input"
            placeholder={PLACEHOLDER}
            value={chat}
            onChange={(e) => setChat(e.target.value)}
            disabled={pending}
          />
          <p className="mt-1 text-xs text-muted">
            Di WhatsApp: tahan pesan → pilih beberapa → Salin, lalu tempel di sini. Chat tidak disimpan di webapp,
            isinya hanya dikirim ke AI untuk dibaca.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-primary flex-1 sm:flex-none"
            disabled={!aiLabel || pending || !chat.trim()}
            onClick={ekstrak}
          >
            {pending ? "Membaca chat…" : "Ekstrak"}
          </button>
          <button type="button" className="btn-ghost" disabled={pending} onClick={reset}>
            Mulai lagi
          </button>
          {aiLabel && <span className="text-xs text-muted">AI: {aiLabel}</span>}
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </section>

      <section className="card space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">2. Data calon klien</h2>
          {fromAi && <span className="badge border-gold-400 text-gold-700">Hasil AI, cek dulu</span>}
        </div>

        <div>
          <div className="label">Calon klien?</div>
          <div className="flex flex-wrap gap-2">
            {CALON_KLIEN.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={lead.calonKlien === c}
                onClick={() => set("calonKlien", c)}
                className={`chip ${lead.calonKlien === c ? "border-accent bg-accent text-accent-ink" : "hover:bg-bg"}`}
              >
                {CALON_LABEL[c]}
              </button>
            ))}
          </div>
          <input
            aria-label="Alasan"
            className="input mt-2"
            placeholder="Alasan singkat"
            value={lead.alasan}
            onChange={(e) => set("alasan", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Text
            id="klien"
            label="Nama klien *"
            placeholder="Bpk Budi / Ibu Sari / nama PT"
            value={lead.klien}
            onChange={(v) => set("klien", v)}
          />
          <Text
            id="hp"
            label="No HP"
            type="tel"
            inputMode="tel"
            placeholder="0812…"
            value={lead.noHp}
            onChange={(v) => set("noHp", v)}
          />
          <Text
            id="perusahaan"
            label="Perusahaan / Consultant"
            value={lead.perusahaan}
            onChange={(v) => set("perusahaan", v)}
          />
          <Text
            id="project"
            label="Nama project"
            placeholder="Ibu Sari - Apartemen Kemang"
            value={lead.namaProject}
            onChange={(v) => set("namaProject", v)}
          />
          <Text id="lokasi" label="Lokasi / kota" value={lead.lokasi} onChange={(v) => set("lokasi", v)} />
          <div>
            <label className="label" htmlFor="interest">
              Interest *
            </label>
            <select
              id="interest"
              className={`input ${lead.interestRagu ? "border-pending" : ""}`}
              value={lead.interest}
              onChange={(e) => {
                set("interest", e.target.value as Interest | "");
                set("interestRagu", false);
              }}
            >
              <option value="">Pilih interest…</option>
              {INTERESTS.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
            {lead.interestRagu && (
              <p className="mt-1 text-xs text-pending-ink">AI ragu: tidak ada yang pas, dipilih yang paling dekat.</p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="source">
              Source
            </label>
            <select
              id="source"
              className="input"
              value={lead.source}
              onChange={(e) => set("source", e.target.value as Source)}
            >
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pic">
              PIC
            </label>
            <select
              id="pic"
              className="input"
              value={pic}
              onChange={(e) => {
                setPic(e.target.value as Pic | "");
                setCopied(null);
              }}
            >
              <option value="">Kosong (isi di sheet)</option>
              {PICS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="tgl">
              Tgl *
            </label>
            <input
              id="tgl"
              type="date"
              className="input"
              value={lead.tgl}
              max={today}
              onChange={(e) => {
                set("tgl", e.target.value);
                set("tglDari", "manual");
              }}
            />
            {fromAi && TGL_DARI[lead.tglDari] && (
              <p className="mt-1 text-xs text-muted">{TGL_DARI[lead.tglDari]}</p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="lastfu">
              Last FU (opsional)
            </label>
            <input
              id="lastfu"
              type="date"
              className="input"
              value={lead.lastFu}
              max={today}
              onChange={(e) => set("lastFu", e.target.value)}
            />
            <p className="mt-1 text-xs text-muted">Tanggal chat terakhir kalau beda hari dengan Tgl.</p>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="kebutuhan">
            Kebutuhan / ukuran
          </label>
          <textarea
            id="kebutuhan"
            rows={2}
            className="input"
            placeholder="Wallpaper kamar anak, 2 dinding 3 x 2,8 m"
            value={lead.kebutuhan}
            onChange={(e) => set("kebutuhan", e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="catatan">
            Catatan
          </label>
          <textarea
            id="catatan"
            rows={2}
            className="input"
            placeholder="Minta penawaran, survey Sabtu."
            value={lead.catatan}
            onChange={(e) => set("catatan", e.target.value)}
          />
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <div>
          <h2 className="text-sm font-bold">3. Baris Pipeline</h2>
          <p className="text-xs text-muted">
            Kebutuhan, lokasi, dan No HP ikut masuk Catatan. Kolom R–T (rumus) tidak diisi.
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-bg text-muted">
              <tr>
                {PIPELINE_COLUMNS.map((c, i) => (
                  <th key={c} className="whitespace-nowrap border-b border-line px-2 py-1.5 font-normal">
                    <span className="mr-1 font-bold">{String.fromCharCode(65 + i)}</span>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {cells.map((v, i) => (
                  <td key={i} className="min-w-20 max-w-72 px-2 py-1.5 align-top">
                    {v || <span className="text-muted">—</span>}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {warnings.length > 0 && (
          <ul className="space-y-0.5 text-xs text-pending-ink">
            {warnings.map((w) => (
              <li key={w}>• {w}</li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-primary w-full sm:w-auto"
            onClick={async () => setCopied((await copyText(toTsv(cells))) ? "ok" : "gagal")}
          >
            Salin baris Pipeline
          </button>
          {copied === "ok" && (
            <span className="text-sm text-done">Tersalin. Klik sel A di baris kosong tab Pipeline, lalu paste.</span>
          )}
          {copied === "gagal" && (
            <span role="alert" className="text-sm text-red-700">
              Gagal menyalin. Coba lagi dari browser lain.
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

function Text({
  id,
  label,
  value,
  onChange,
  ...props
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "id">) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </div>
  );
}
