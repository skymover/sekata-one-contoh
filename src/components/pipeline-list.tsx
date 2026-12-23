"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CekAlertIcon, IdleBadge, TahapBadge } from "@/components/pipeline-badges";
import {
  BULAN_PENDEK,
  PIPELINE_TABS,
  PIPELINE_TAB_LABEL,
  PICS,
  SALES_BUCKETS,
  availableQuoYears,
  filterPipelineRows,
  formatRp,
  formatTanggalId,
  sortPipelineRows,
  summarizePipeline,
  type PipelinePic,
  type PipelineTab,
} from "@/lib/pipeline";
import type { PipelineCalcRow, SalesBucket } from "@/lib/types";

function buildUrl(params: {
  tab: PipelineTab;
  sales: SalesBucket | "";
  pic: PipelinePic | "";
  bulan: string;
  q: string;
}): string {
  const sp = new URLSearchParams();
  if (params.tab !== "aktif") sp.set("status", params.tab);
  if (params.sales) sp.set("sales", params.sales);
  if (params.pic) sp.set("pic", params.pic);
  if (params.bulan) sp.set("bulan", params.bulan);
  if (params.q.trim()) sp.set("q", params.q.trim());
  const qs = sp.toString();
  return qs ? `/pipeline?${qs}` : "/pipeline";
}

function splitBulan(bulan: string): { tahun: string; bulanAngka: string } {
  if (/^\d{4}-\d{2}$/.test(bulan)) {
    return { tahun: bulan.slice(0, 4), bulanAngka: bulan.slice(5, 7) };
  }
  if (/^\d{4}$/.test(bulan)) {
    return { tahun: bulan, bulanAngka: "" };
  }
  return { tahun: "", bulanAngka: "" };
}

export function PipelineList({
  rows,
  initialTab,
  initialSales,
  initialPic,
  initialBulan,
  initialQuery,
  currentYear,
}: {
  rows: PipelineCalcRow[];
  initialTab: PipelineTab;
  initialSales: SalesBucket | "";
  initialPic: PipelinePic | "";
  initialBulan: string;
  initialQuery: string;
  currentYear: number;
}) {
  const [tab, setTab] = useState<PipelineTab>(initialTab);
  const [sales, setSales] = useState<SalesBucket | "">(initialSales);
  const [pic, setPic] = useState<PipelinePic | "">(initialPic);
  const [bulan, setBulan] = useState<string>(initialBulan);
  const [query, setQuery] = useState<string>(initialQuery);

  const summary = useMemo(() => summarizePipeline(rows, currentYear), [rows, currentYear]);
  const quoYears = useMemo(() => availableQuoYears(rows, currentYear), [rows, currentYear]);

  const shown = useMemo(
    () => sortPipelineRows(filterPipelineRows(rows, { tab, sales, pic, bulan, q: query }), tab),
    [rows, tab, sales, pic, bulan, query],
  );

  function syncUrl(next: {
    tab: PipelineTab;
    sales: SalesBucket | "";
    pic: PipelinePic | "";
    bulan: string;
    q: string;
  }) {
    window.history.replaceState(null, "", buildUrl(next));
  }

  function updateFilter(patch: Partial<{ tab: PipelineTab; sales: SalesBucket | ""; pic: PipelinePic | ""; bulan: string; q: string }>) {
    const next = {
      tab: patch.tab ?? tab,
      sales: patch.sales ?? sales,
      pic: patch.pic ?? pic,
      bulan: patch.bulan ?? bulan,
      q: patch.q ?? query,
    };
    if (patch.tab !== undefined) setTab(patch.tab);
    if (patch.sales !== undefined) setSales(patch.sales);
    if (patch.pic !== undefined) setPic(patch.pic);
    if (patch.bulan !== undefined) setBulan(patch.bulan);
    if (patch.q !== undefined) setQuery(patch.q);
    syncUrl(next);
  }

  const { tahun: selectedTahun, bulanAngka: selectedBulanAngka } = splitBulan(bulan);
  const hasActiveFilter = tab !== "aktif" || sales !== "" || pic !== "" || bulan !== "" || query.trim() !== "";

  return (
    <div className="space-y-5">
      {/* Ringkasan angka kunci */}
      <section aria-label="Ringkasan pipeline" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <div className="eyebrow">Terbuka (Aktif)</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <div className="text-2xl font-light text-ink tabular-nums">{summary.terbukaJml}</div>
            <div className="text-sm font-bold text-ink tabular-nums">{formatRp(summary.terbukaNilai)}</div>
          </div>
          <div className="mt-0.5 text-xs text-muted">Calon klien &amp; penawaran berjalan</div>
        </div>

        <div className="card p-4">
          <div className="eyebrow">Perlu FU (16–45 hari)</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <div className="text-2xl font-light text-pending-ink tabular-nums">{summary.perluFuJml}</div>
            <button
              type="button"
              onClick={() => updateFilter({ tab: "perlu_fu" })}
              className="link text-xs font-bold"
            >
              Lihat daftar →
            </button>
          </div>
          <div className="mt-0.5 text-xs text-muted">Butuh follow-up sebelum auto-close &gt;45 hari</div>
        </div>

        <div className="card p-4">
          <div className="eyebrow">Diproses ({currentYear})</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <div className="text-2xl font-light text-done tabular-nums">{summary.diprosesTahunIniJml}</div>
            <div className="text-sm font-bold text-ink tabular-nums">{formatRp(summary.diprosesTahunIniNilai)}</div>
          </div>
          <div className="mt-0.5 text-xs text-muted">Berdasarkan Tgl SO (fallback Quo Date)</div>
        </div>
      </section>

      {/* Tab status */}
      <div
        role="tablist"
        aria-label="Status pipeline"
        className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 md:mx-0 md:flex-wrap md:px-0"
      >
        {PIPELINE_TABS.map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => updateFilter({ tab: t })}
              className={`chip shrink-0 focus-visible:-outline-offset-2 ${
                active ? "border-ink bg-ink text-bg" : "hover:bg-bg"
              }`}
            >
              <span>{PIPELINE_TAB_LABEL[t]}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                  active ? "bg-white/15 text-white" : "bg-bg text-muted"
                }`}
              >
                {summary.tabCounts[t]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter & pencarian */}
      <div className="card grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-2 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-4">
          <label htmlFor="pipeline-q" className="sr-only">
            Cari klien, project, Quo No, atau consultant
          </label>
          <input
            id="pipeline-q"
            name="q"
            type="search"
            autoComplete="off"
            spellCheck={false}
            className="input"
            placeholder="Cari klien, project, Quo No, consultant…"
            value={query}
            onChange={(e) => updateFilter({ q: e.target.value })}
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="pipeline-sales" className="sr-only">
            Filter sales
          </label>
          <select
            id="pipeline-sales"
            name="sales"
            className="input"
            value={sales}
            onChange={(e) => updateFilter({ sales: e.target.value as SalesBucket | "" })}
          >
            <option value="">Semua sales</option>
            {SALES_BUCKETS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="pipeline-pic" className="sr-only">
            Filter PIC
          </label>
          <select
            id="pipeline-pic"
            name="pic"
            className="input"
            value={pic}
            onChange={(e) => updateFilter({ pic: e.target.value as PipelinePic | "" })}
          >
            <option value="">Semua PIC</option>
            {PICS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="pipeline-tahun" className="sr-only">
            Filter tahun Quo Date
          </label>
          <select
            id="pipeline-tahun"
            name="tahun"
            className="input"
            value={selectedTahun}
            onChange={(e) => {
              const nextYear = e.target.value;
              if (!nextYear) {
                updateFilter({ bulan: "" });
              } else {
                updateFilter({
                  bulan: selectedBulanAngka ? `${nextYear}-${selectedBulanAngka}` : nextYear,
                });
              }
            }}
          >
            <option value="">Semua tahun Quo</option>
            {quoYears.map((y) => (
              <option key={y} value={String(y)}>
                Quo {y}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="pipeline-bulan" className="sr-only">
            Filter bulan Quo Date
          </label>
          <select
            id="pipeline-bulan"
            name="bulan"
            className="input"
            value={selectedBulanAngka}
            onChange={(e) => {
              const nextMonth = e.target.value;
              const yearBase = selectedTahun || String(currentYear);
              updateFilter({ bulan: nextMonth ? `${yearBase}-${nextMonth}` : selectedTahun });
            }}
          >
            <option value="">Semua bulan Quo</option>
            {BULAN_PENDEK.map((label, idx) => {
              const val = String(idx + 1).padStart(2, "0");
              return (
                <option key={val} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Info jumlah hasil & tombol reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <p aria-live="polite" className="tabular-nums">
          Menampilkan <b>{shown.length}</b> dari {rows.length} baris ({PIPELINE_TAB_LABEL[tab]})
          {tab === "aktif" || tab === "perlu_fu"
            ? " · urut hari diam terlama"
            : " · urut Quo Date / Tgl terbaru"}
        </p>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={() => updateFilter({ tab: "aktif", sales: "", pic: "", bulan: "", q: "" })}
            className="link text-xs font-bold"
          >
            Reset filter
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          Belum ada data pipeline yang dapat ditampilkan.
        </div>
      ) : shown.length === 0 ? (
        <div className="card space-y-3 p-8 text-center">
          <p className="text-sm text-muted">Tidak ada baris pipeline yang cocok dengan filter ini.</p>
          <button
            type="button"
            onClick={() => updateFilter({ tab: "semua", sales: "", pic: "", bulan: "", q: "" })}
            className="btn-ghost"
          >
            Tampilkan semua baris
          </button>
        </div>
      ) : (
        <>
          {/* Mobile 390px: kartu */}
          <div className="space-y-3 md:hidden">
            {shown.map((r) => (
              <Link
                key={r.id}
                href={`/pipeline/${r.id}`}
                className="card block space-y-2.5 p-4 transition-colors duration-150 ease-out hover:border-gold-400"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold break-words text-ink">{r.klien}</div>
                    {r.consultant_eff && (
                      <div className="mt-0.5 truncate text-xs text-muted">{r.consultant_eff}</div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <CekAlertIcon cek={r.cek} />
                    <TahapBadge tahap={r.tahap_efektif} />
                  </div>
                </div>

                {r.project_name && (
                  <div className="text-sm break-words text-ink">{r.project_name}</div>
                )}

                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs tabular-nums">
                  <div className="text-muted">
                    {r.quo_no ? (
                      <>
                        <span className="font-bold text-ink">{r.quo_no}</span>
                        {r.quo_date && ` · ${formatTanggalId(r.quo_date)}`}
                      </>
                    ) : (
                      <span>Tgl masuk: {formatTanggalId(r.tgl)}</span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-ink">{formatRp(r.quo_value)}</div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-muted">
                  <span>
                    {r.sales} ({r.pic}) · FU: {formatTanggalId(r.last_fu)}
                  </span>
                  <IdleBadge hariDiam={r.hari_diam} idle={r.idle} />
                </div>
              </Link>
            ))}
          </div>

          {/* Desktop: tabel ringkas */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-bg text-xs text-muted uppercase">
                  <th className="px-3 py-2.5">Klien</th>
                  <th className="px-3 py-2.5">Project</th>
                  <th className="px-3 py-2.5">Tahap efektif</th>
                  <th className="px-3 py-2.5">Diam</th>
                  <th className="px-3 py-2.5">Quo No</th>
                  <th className="px-3 py-2.5">Quo Date</th>
                  <th className="px-3 py-2.5 text-right">Nilai</th>
                  <th className="px-3 py-2.5">Sales / PIC</th>
                  <th className="px-3 py-2.5">Last FU</th>
                  <th className="px-2 py-2.5 text-center">Cek</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((r) => (
                  <tr key={r.id} className="align-top transition-colors duration-150 ease-out hover:bg-bg/60">
                    <td className="px-3 py-2.5">
                      <Link href={`/pipeline/${r.id}`} className="link font-bold text-ink">
                        {r.klien}
                      </Link>
                      {r.consultant_eff && (
                        <div className="mt-0.5 text-xs text-muted">{r.consultant_eff}</div>
                      )}
                    </td>
                    <td className="max-w-52 px-3 py-2.5">
                      <div className="break-words text-ink">{r.project_name || <span className="text-muted">—</span>}</div>
                      {r.interest && <div className="mt-0.5 text-xs text-muted">{r.interest}</div>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <TahapBadge tahap={r.tahap_efektif} />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <IdleBadge hariDiam={r.hari_diam} idle={r.idle} />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {r.quo_no || <span className="text-muted">—</span>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {formatTanggalId(r.quo_date)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold whitespace-nowrap tabular-nums">
                      {formatRp(r.quo_value)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="text-ink">{r.sales}</div>
                      <div className="text-xs text-muted">{r.pic}</div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {formatTanggalId(r.last_fu)}
                    </td>
                    <td className="px-2 py-2.5 text-center whitespace-nowrap">
                      {r.cek.length > 0 ? <CekAlertIcon cek={r.cek} /> : <span className="text-muted">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
