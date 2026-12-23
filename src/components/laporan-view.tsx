import Link from "next/link";
import {
  BULAN_PENDEK,
  SALES_BUCKETS,
  computeLaporan1,
  computeLaporan3,
  computeLaporan3b,
  formatPersen,
  formatRp,
  normalizeLaporan1b,
} from "@/lib/pipeline";
import { todayJakarta } from "@/lib/lead";
import type { Laporan1bRow, PipelineCalcRow } from "@/lib/types";

export function LaporanView({
  year,
  years,
  rows,
  laporan1bRows,
  monthlyTarget,
}: {
  year: number;
  years: number[];
  rows: PipelineCalcRow[];
  laporan1bRows: Laporan1bRow[];
  monthlyTarget: number | null;
}) {
  const l1 = computeLaporan1(rows, year, monthlyTarget, todayJakarta());
  const l1b = normalizeLaporan1b(laporan1bRows, year);
  const l3 = computeLaporan3(rows, year);
  const l3b = computeLaporan3b(rows, year);

  return (
    <div className="space-y-8">
      {/* Pemilih tahun */}
      <div className="flex flex-wrap items-center gap-2" role="navigation" aria-label="Pilih tahun laporan">
        <span className="eyebrow mr-1">Tahun</span>
        {years.map((y) => {
          const active = y === year;
          return (
            <Link
              key={y}
              href={`/laporan?tahun=${y}`}
              aria-current={active ? "page" : undefined}
              className={`chip tabular-nums focus-visible:-outline-offset-2 ${
                active ? "border-ink bg-ink text-bg" : "hover:bg-bg"
              }`}
            >
              {y}
            </Link>
          );
        })}
      </div>

      {/* Ringkasan KPI tahun terpilih */}
      <section aria-label={`Ringkasan tahun ${year}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4">
          <div className="eyebrow">Diproses (SO {year})</div>
          <div className="mt-1 text-2xl font-light text-done tabular-nums">{l1.total.diproses}</div>
          <div className="mt-1 text-sm font-bold text-ink tabular-nums">
            {formatRp(l1.total.nilaiDiproses)}
          </div>
          <div className="mt-0.5 text-xs text-muted tabular-nums">
            {l1.total.pctTarget !== null
              ? `${formatPersen(l1.total.pctTarget)} dari target tahunan`
              : "Target belum diset"}
          </div>
        </div>

        <div className="card p-4">
          <div className="eyebrow">Penawaran ({year})</div>
          <div className="mt-1 text-2xl font-light text-ink tabular-nums">{l1b.total.penawaran}</div>
          <div className="mt-1 text-sm font-bold text-ink tabular-nums">
            Berhasil {formatPersen(l1b.total.pct_berhasil)}
          </div>
          <div className="mt-0.5 text-xs text-muted">Tanpa dobel revisi (per Quo Date)</div>
        </div>

        <div className="card p-4">
          <div className="eyebrow">Batal / Lost ({year})</div>
          <div className="mt-1 text-2xl font-light text-red-700 tabular-nums">{l1b.total.batal_lost}</div>
          <div className="mt-1 text-sm font-bold text-ink tabular-nums">
            {formatRp(l1b.total.nilai_batal_lost)}
          </div>
          <div className="mt-0.5 text-xs text-muted">Manual + auto &gt;45 hari</div>
        </div>

        <div className="card p-4">
          <div className="eyebrow">Terbuka ({year})</div>
          <div className="mt-1 text-2xl font-light text-ongoing tabular-nums">{l1b.total.terbuka}</div>
          <div className="mt-1 text-sm font-bold text-ink tabular-nums">
            {formatRp(l1b.total.nilai_terbuka)}
          </div>
          <div className="mt-0.5 text-xs text-muted">Penawaran aktif tahun {year}</div>
        </div>
      </section>

      {/* 1. Ringkasan per bulan */}
      <section className="space-y-3">
        <div>
          <h2 className="section-title mb-1">1. Ringkasan per bulan ({year})</h2>
          <p className="text-xs text-muted">
            Calon klien baru per bulan Tgl · Penawaran per bulan Quo Date · Diproses (SO) per bulan Tgl SO (fallback Quo Date).
          </p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-bg text-xs text-muted uppercase">
                <th className="sticky left-0 bg-bg px-3 py-2.5">Bulan</th>
                <th className="px-3 py-2.5 text-right">Calon klien</th>
                <th className="px-3 py-2.5 text-right">Penawaran</th>
                <th className="px-3 py-2.5 text-right">Diproses (SO)</th>
                <th className="px-3 py-2.5 text-right">Nilai Diproses</th>
                <th className="px-3 py-2.5 text-right">Target</th>
                <th className="px-3 py-2.5 text-right">% Target</th>
                <th className="px-3 py-2.5 text-right">Konversi → SO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {l1.months.map((m) => (
                <tr key={m.periode} className="hover:bg-bg/50">
                  <td className="sticky left-0 bg-card px-3 py-2 font-bold text-ink">
                    {BULAN_PENDEK[m.month - 1]}
                  </td>
                  <td className="px-3 py-2 text-right">{m.calonKlien}</td>
                  <td className="px-3 py-2 text-right">{m.penawaran}</td>
                  <td className="px-3 py-2 text-right font-bold">{m.diproses}</td>
                  <td className="px-3 py-2 text-right">{formatRp(m.nilaiDiproses)}</td>
                  <td className="px-3 py-2 text-right text-muted">{formatRp(m.target)}</td>
                  <td className="px-3 py-2 text-right">{formatPersen(m.pctTarget)}</td>
                  <td className="px-3 py-2 text-right">{formatPersen(m.pctKonversi)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-bg font-bold tabular-nums">
                <td className="sticky left-0 bg-bg px-3 py-2.5">Total</td>
                <td className="px-3 py-2.5 text-right">{l1.total.calonKlien}</td>
                <td className="px-3 py-2.5 text-right">{l1.total.penawaran}</td>
                <td className="px-3 py-2.5 text-right">{l1.total.diproses}</td>
                <td className="px-3 py-2.5 text-right">{formatRp(l1.total.nilaiDiproses)}</td>
                <td className="px-3 py-2.5 text-right text-muted">{formatRp(l1.total.target)}</td>
                <td className="px-3 py-2.5 text-right">{formatPersen(l1.total.pctTarget)}</td>
                <td className="px-3 py-2.5 text-right">{formatPersen(l1.total.pctKonversi)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 1b. Hasil penawaran */}
      <section className="space-y-3">
        <div>
          <h2 className="section-title mb-1">1b. Hasil penawaran ({year})</h2>
          <p className="text-xs text-muted">
            Dari fungsi DB <code>sales_laporan_1b</code> per bulan Quo Date, revisi tidak dihitung dobel. % berhasil = Diproses ÷ (Diproses + Batal/Lost).
          </p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-bg text-xs text-muted uppercase">
                <th className="sticky left-0 bg-bg px-3 py-2.5">Bulan</th>
                <th className="px-3 py-2.5 text-right">Penawaran</th>
                <th className="px-3 py-2.5 text-right">Diproses</th>
                <th className="px-3 py-2.5 text-right">Batal/Lost</th>
                <th className="px-3 py-2.5 text-right">Terbuka</th>
                <th className="px-3 py-2.5 text-right">% Berhasil</th>
                <th className="px-3 py-2.5 text-right">Nilai Batal/Lost</th>
                <th className="px-3 py-2.5 text-right">Nilai Terbuka</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {l1b.months.map((m) => (
                <tr key={m.periode} className="hover:bg-bg/50">
                  <td className="sticky left-0 bg-card px-3 py-2 font-bold text-ink">
                    {BULAN_PENDEK[m.month - 1]}
                  </td>
                  <td className="px-3 py-2 text-right">{m.penawaran}</td>
                  <td className="px-3 py-2 text-right font-bold text-done">{m.diproses}</td>
                  <td className="px-3 py-2 text-right text-red-700">{m.batal_lost}</td>
                  <td className="px-3 py-2 text-right text-ongoing">{m.terbuka}</td>
                  <td className="px-3 py-2 text-right">{formatPersen(m.pct_berhasil)}</td>
                  <td className="px-3 py-2 text-right">{formatRp(m.nilai_batal_lost)}</td>
                  <td className="px-3 py-2 text-right">{formatRp(m.nilai_terbuka)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-bg font-bold tabular-nums">
                <td className="sticky left-0 bg-bg px-3 py-2.5">Total</td>
                <td className="px-3 py-2.5 text-right">{l1b.total.penawaran}</td>
                <td className="px-3 py-2.5 text-right text-done">{l1b.total.diproses}</td>
                <td className="px-3 py-2.5 text-right text-red-700">{l1b.total.batal_lost}</td>
                <td className="px-3 py-2.5 text-right text-ongoing">{l1b.total.terbuka}</td>
                <td className="px-3 py-2.5 text-right">{formatPersen(l1b.total.pct_berhasil)}</td>
                <td className="px-3 py-2.5 text-right">{formatRp(l1b.total.nilai_batal_lost)}</td>
                <td className="px-3 py-2.5 text-right">{formatRp(l1b.total.nilai_terbuka)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 3. Per sales (Diproses) */}
      <section className="space-y-3">
        <div>
          <h2 className="section-title mb-1">3. Per sales — Diproses ({year})</h2>
          <p className="text-xs text-muted">
            Per bulan Tgl SO (fallback Quo Date). RES &amp; VLES digabung ke <b>Joint (ES)</b>.
          </p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-bg text-xs text-muted uppercase">
                <th rowSpan={2} className="sticky left-0 bg-bg px-3 py-2.5 align-bottom">
                  Bulan
                </th>
                {SALES_BUCKETS.map((s) => (
                  <th key={s} colSpan={2} className="border-l border-line px-3 py-2 text-center">
                    {s}
                  </th>
                ))}
                <th colSpan={2} className="border-l border-line px-3 py-2 text-center text-ink">
                  Total
                </th>
              </tr>
              <tr className="border-b border-line bg-bg text-[11px] text-muted uppercase">
                {[...SALES_BUCKETS, "Total"].map((label) => (
                  <th
                    key={`${label}-jml`}
                    className="border-l border-line px-2.5 py-1.5 text-right"
                  >
                    Jml
                  </th>
                )).flatMap((jmlTh, idx) => [
                  jmlTh,
                  <th
                    key={`${idx}-nilai`}
                    className="px-3 py-1.5 text-right"
                  >
                    Nilai (Rp)
                  </th>,
                ])}
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {l3.months.map((m) => (
                <tr key={m.periode} className="hover:bg-bg/50">
                  <td className="sticky left-0 bg-card px-3 py-2 font-bold text-ink">
                    {BULAN_PENDEK[m.month - 1]}
                  </td>
                  {SALES_BUCKETS.flatMap((s) => [
                    <td
                      key={`${s}-jml`}
                      className="border-l border-line px-2.5 py-2 text-right text-muted"
                    >
                      {m.bySales[s].jml}
                    </td>,
                    <td key={`${s}-nilai`} className="px-3 py-2 text-right whitespace-nowrap">
                      {formatRp(m.bySales[s].nilai)}
                    </td>,
                  ])}
                  <td className="border-l border-line px-2.5 py-2 text-right font-bold">
                    {m.total.jml}
                  </td>
                  <td className="px-3 py-2 text-right font-bold whitespace-nowrap">
                    {formatRp(m.total.nilai)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-bg font-bold tabular-nums">
                <td className="sticky left-0 bg-bg px-3 py-2.5">Total</td>
                {SALES_BUCKETS.flatMap((s) => [
                  <td
                    key={`${s}-tot-jml`}
                    className="border-l border-line px-2.5 py-2.5 text-right"
                  >
                    {l3.total.bySales[s].jml}
                  </td>,
                  <td key={`${s}-tot-nilai`} className="px-3 py-2.5 text-right whitespace-nowrap">
                    {formatRp(l3.total.bySales[s].nilai)}
                  </td>,
                ])}
                <td className="border-l border-line px-2.5 py-2.5 text-right">
                  {l3.total.total.jml}
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  {formatRp(l3.total.total.nilai)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 3b. Hasil penawaran per sales */}
      <section className="space-y-3">
        <div>
          <h2 className="section-title mb-1">3b. Hasil penawaran per sales ({year})</h2>
          <p className="text-xs text-muted">
            Tahun {year} per Quo Date, revisi tidak dihitung dobel. RES &amp; VLES tetap di <b>Joint (ES)</b>.
          </p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-bg text-xs text-muted uppercase">
                <th className="sticky left-0 bg-bg px-3 py-2.5">Sales</th>
                <th className="px-3 py-2.5 text-right">Penawaran</th>
                <th className="px-3 py-2.5 text-right">Diproses</th>
                <th className="px-3 py-2.5 text-right">Batal/Lost</th>
                <th className="px-3 py-2.5 text-right">Terbuka</th>
                <th className="px-3 py-2.5 text-right">% Berhasil</th>
                <th className="px-3 py-2.5 text-right">Nilai Batal/Lost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {l3b.rows.map((r) => (
                <tr key={r.sales} className="hover:bg-bg/50">
                  <td className="sticky left-0 bg-card px-3 py-2.5 font-bold text-ink">{r.sales}</td>
                  <td className="px-3 py-2.5 text-right">{r.penawaran}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-done">{r.diproses}</td>
                  <td className="px-3 py-2.5 text-right text-red-700">{r.batalLost}</td>
                  <td className="px-3 py-2.5 text-right text-ongoing">{r.terbuka}</td>
                  <td className="px-3 py-2.5 text-right">{formatPersen(r.pctBerhasil)}</td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    {formatRp(r.nilaiBatalLost)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-bg font-bold tabular-nums">
                <td className="sticky left-0 bg-bg px-3 py-2.5">Total</td>
                <td className="px-3 py-2.5 text-right">{l3b.total.penawaran}</td>
                <td className="px-3 py-2.5 text-right text-done">{l3b.total.diproses}</td>
                <td className="px-3 py-2.5 text-right text-red-700">{l3b.total.batalLost}</td>
                <td className="px-3 py-2.5 text-right text-ongoing">{l3b.total.terbuka}</td>
                <td className="px-3 py-2.5 text-right">{formatPersen(l3b.total.pctBerhasil)}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  {formatRp(l3b.total.nilaiBatalLost)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
