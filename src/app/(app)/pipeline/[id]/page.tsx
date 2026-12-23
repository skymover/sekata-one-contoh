import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import {
  IdleBadge,
  MirrorBanner,
  PipelineStatusBadge,
  TahapBadge,
} from "@/components/pipeline-badges";
import { StatusBadge } from "@/components/status-badge";
import { requirePipelineReader } from "@/lib/auth";
import { getLatestPipelineBatch, getPipelineDetail } from "@/lib/data";
import {
  FOLLOWUP_KIND_LABEL,
  TAHAP_LABEL,
  formatRp,
  formatTanggalId,
  formatTimestampWIB,
} from "@/lib/pipeline";
import { isFapOnlyPipeline } from "@/lib/roles";
import type { PipelineRefRow } from "@/lib/types";

export const metadata: Metadata = { title: "Detail pipeline" };

export default function PipelineDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      {params.then(({ id }) => (
        <PipelineDetailContent id={id} />
      ))}
    </Suspense>
  );
}

async function PipelineDetailContent({ id }: { id: string }) {
  const user = await requirePipelineReader();
  const [detail, batch] = await Promise.all([getPipelineDetail(id), getLatestPipelineBatch()]);
  if (!detail) notFound();

  const { row, raw, client, project, followups, revisiAsal, revisiPenerus } = detail;
  const fapOnly = isFapOnlyPipeline(user);

  const clientStatusNote = raw?.client_status
    ? "Override baris"
    : row.legacy_id
      ? "Baris legacy (tidak pakai default klien)"
      : client
        ? `Otomatis (awal klien: ${client.initial_status})`
        : "Otomatis";

  const clientTypeNote = overrideNote(
    raw?.client_type ?? null,
    client?.default_client_type ?? null,
    Boolean(row.legacy_id),
  );
  const consultantNote = overrideNote(
    raw?.consultant?.name ?? null,
    client?.default_consultant?.name ?? null,
    Boolean(row.legacy_id),
  );
  const projectTypeNote = overrideNote(
    raw?.project_type ?? null,
    client?.default_project_type ?? null,
    Boolean(row.legacy_id),
  );
  const terminNote = overrideNote(
    raw?.termin !== null && raw?.termin !== undefined ? `${raw.termin} termin` : null,
    client?.default_termin !== null && client?.default_termin !== undefined
      ? `${client.default_termin} termin`
      : null,
    Boolean(row.legacy_id),
  );

  const hasRevisionChain =
    Boolean(row.revisi_dari) || revisiAsal.length > 0 || revisiPenerus.length > 0;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/pipeline" className="link tap mb-2 text-sm">
          ← Daftar pipeline
        </Link>
        <PageHeader
          title={row.klien}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <PipelineStatusBadge status={row.status} />
              <TahapBadge tahap={row.tahap_efektif} />
              {row.hari_diam !== null && <IdleBadge hariDiam={row.hari_diam} idle={row.idle} />}
              <span className="text-ink">
                {row.sales} ({row.pic})
              </span>
              {row.company && (
                <span className="badge border-line bg-bg text-ink">{row.company}</span>
              )}
            </span>
          }
        />
      </div>

      <MirrorBanner batch={batch} fapOnly={fapOnly} />

      {/* Peringatan cek */}
      {row.cek.length > 0 && (
        <section className="card border-pending/50 bg-pending/10 p-4">
          <div className="mb-2 flex items-center gap-2 font-bold text-pending-ink">
            <span>Perlu dicek ({row.cek.length})</span>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
            {row.cek.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Ringkasan penawaran */}
      <section className="card p-4">
        <div className="eyebrow mb-3">Ringkasan penawaran</div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted">Quo No</div>
            <div className="text-base font-bold break-words tabular-nums">
              {row.quo_no || <span className="font-normal text-muted">—</span>}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Quo Date</div>
            <div className="text-base tabular-nums">{formatTanggalId(row.quo_date)}</div>
          </div>
          <div>
            <div className="text-xs text-muted">Nilai DPP</div>
            <div className="text-lg font-bold tabular-nums">{formatRp(row.quo_value)}</div>
          </div>
          <div>
            <div className="text-xs text-muted">Tgl SO</div>
            <div className="text-base tabular-nums">{formatTanggalId(row.so_date)}</div>
            {!row.so_date && row.tgl_so_eff && (
              <div className="mt-0.5 text-xs text-muted tabular-nums">
                Laporan pakai Quo Date: {formatTanggalId(row.tgl_so_eff)}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Semua kolom A–X (versi efektif + asli/default bila override) */}
      <section className="space-y-3">
        <h2 className="section-title">Detail kolom Pipeline (A–X)</h2>
        <div className="card grid grid-cols-1 gap-4 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label="A · Tahap efektif"
            value={TAHAP_LABEL[row.tahap_efektif]}
            note={
              row.tahap_efektif !== row.tahap
                ? `Tahap asli di sheet: ${TAHAP_LABEL[row.tahap]}`
                : undefined
            }
          />
          <Field label="B · Tgl masuk" value={formatTanggalId(row.tgl)} tabular />
          <Field label="C · PIC / Sales" value={`${row.pic} · ${row.sales}`} />
          <Field label="D · Klien" value={row.klien} />
          <Field label="E · Source" value={row.source} />
          <Field label="F · Interest" value={row.interest} />
          <Field label="G · Nama Project" value={row.project_name} />
          <Field label="H · Last FU" value={formatTanggalId(row.last_fu)} tabular />
          <Field label="J · Quo No" value={row.quo_no} tabular />
          <Field label="K · Quo Date" value={formatTanggalId(row.quo_date)} tabular />
          <Field label="L · Quo Value (DPP)" value={formatRp(row.quo_value)} tabular />
          <Field label="M · Client Status" value={row.client_status_eff} note={clientStatusNote} />
          <Field label="N · Client Type" value={row.client_type_eff} note={clientTypeNote} />
          <Field label="O · Consultant" value={row.consultant_eff} note={consultantNote} />
          <Field label="P · Project Type" value={row.project_type_eff} note={projectTypeNote} />
          <Field
            label="Q · Termin"
            value={row.termin_eff !== null ? `${row.termin_eff} termin` : null}
            note={terminNote}
            tabular
          />
          <Field label="R · Company" value={row.company} />
          <Field
            label="S · Hari diam"
            value={row.hari_diam !== null ? `${row.hari_diam} hari` : null}
            note={row.perlu_fu ? "Masuk antrean Perlu FU (16–45 hari)" : undefined}
            tabular
          />
          <Field label="U · Legacy ID" value={row.legacy_id} tabular />
          <Field label="V · Nama Asli" value={raw?.nama_asli} />
          <Field label="W · Revisi dari" value={row.revisi_dari} tabular />
          <Field label="X · Tgl SO" value={formatTanggalId(row.so_date)} tabular />
          <Field
            label="Baris sheet"
            value={row.sheet_row !== null ? `Baris #${row.sheet_row}` : null}
            note={row.needs_review ? "Perlu dilengkapi (dari Accurate)" : undefined}
            tabular
          />
          {raw?.accurate_synced_at && (
            <Field
              label="Sync Accurate"
              value={formatTimestampWIB(raw.accurate_synced_at)}
              tabular
            />
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="I · Catatan" value={row.catatan} />
          </div>
        </div>
      </section>

      {/* Rantai revisi */}
      <section className="space-y-3">
        <h2 className="section-title">Rantai revisi</h2>
        {!hasRevisionChain ? (
          <div className="card p-4 text-sm text-muted">
            Baris ini bukan revisi dan belum memiliki penawaran revisi penerus.
          </div>
        ) : (
          <div className="card divide-y divide-line">
            {revisiAsal.map((item) => (
              <RevisionRow key={item.id} item={item} relation="Direvisi (asal)" />
            ))}
            {row.revisi_dari && revisiAsal.length === 0 && (
              <div className="px-4 py-3 text-sm text-muted">
                Merevisi <b className="text-ink tabular-nums">{row.revisi_dari}</b> (baris asal tidak terlihat oleh akses saat ini).
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-bg/70 px-4 py-3 text-sm">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge border-gold-400 bg-card font-bold text-gold-700">Saat ini</span>
                  <span className="font-bold tabular-nums">{row.quo_no || "Tanpa Quo No"}</span>
                  <PipelineStatusBadge status={row.status} />
                </div>
                <div className="mt-1 text-xs text-muted">
                  {row.project_name || row.klien} · {formatTanggalId(row.quo_date)}
                </div>
              </div>
              <div className="font-bold tabular-nums">{formatRp(row.quo_value)}</div>
            </div>
            {revisiPenerus.map((item) => (
              <RevisionRow key={item.id} item={item} relation="Merevisi baris ini" />
            ))}
          </div>
        )}
      </section>

      {/* Project tertaut & Master Klien */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="section-title">Project tertaut</h2>
          {project ? (
            <Link
              href={`/projects/${project.id}`}
              className="card block space-y-2 p-4 transition-colors duration-150 ease-out hover:border-gold-400"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-ink">{project.name}</div>
                <StatusBadge status={project.status} />
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-muted tabular-nums">
                {project.quo_no && <span>QUO: {project.quo_no}</span>}
                {project.ro_no && <span>RO: {project.ro_no}</span>}
              </div>
              <div className="text-xs font-bold text-gold-700">Buka detail project →</div>
            </Link>
          ) : (
            <div className="card p-4 text-sm text-muted">
              Belum tertaut ke project di aplikasi.
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="section-title">Master klien</h2>
          {client ? (
            <div className="card space-y-3 p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="font-bold text-ink">{client.name}</div>
                <span className="badge border-line bg-bg text-ink">
                  {client.from_master ? "Master Klien" : "Baru dari Pipeline"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-muted">Status awal</div>
                  <div className="font-bold text-ink">{client.initial_status}</div>
                </div>
                <div>
                  <div className="text-muted">Default client type</div>
                  <div className="text-ink">{client.default_client_type || "—"}</div>
                </div>
                <div>
                  <div className="text-muted">Default consultant</div>
                  <div className="text-ink">{client.default_consultant?.name || "—"}</div>
                </div>
                <div>
                  <div className="text-muted">Default project type</div>
                  <div className="text-ink">{client.default_project_type || "—"}</div>
                </div>
                <div>
                  <div className="text-muted">Default termin</div>
                  <div className="text-ink tabular-nums">
                    {client.default_termin !== null ? `${client.default_termin} termin` : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-muted">Peran</div>
                  <div className="text-ink">{client.peran || "—"}</div>
                </div>
              </div>
              {client.notes && (
                <div className="border-t border-line pt-2 text-xs text-muted">
                  Catatan klien: {client.notes}
                </div>
              )}
            </div>
          ) : (
            <div className="card p-4 text-sm text-muted">Data master klien tidak tersedia.</div>
          )}
        </div>
      </section>

      {/* Riwayat Follow-up */}
      <section className="space-y-3">
        <h2 className="section-title tabular-nums">Riwayat follow-up ({followups.length})</h2>
        {followups.length === 0 ? (
          <div className="card p-4 text-sm text-muted">
            Belum ada riwayat follow-up di aplikasi (pada fase cermin, aktivitas FU dicatat lewat kolom Last FU &amp; Catatan di sheet).
          </div>
        ) : (
          <div className="card divide-y divide-line">
            {followups.map((fu) => (
              <div key={fu.id} className="space-y-1 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="badge border-line bg-bg text-ink">
                      {FOLLOWUP_KIND_LABEL[fu.kind] ?? fu.kind}
                    </span>
                    <span className="font-bold text-ink tabular-nums">{formatTanggalId(fu.tgl)}</span>
                  </div>
                  <span className="text-muted">
                    {fu.author?.full_name || "Sistem"} · {formatTimestampWIB(fu.created_at)}
                  </span>
                </div>
                {fu.note && <p className="text-ink break-words">{fu.note}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function overrideNote(
  rowValue: string | null,
  clientDefault: string | null,
  isLegacy: boolean,
): string | undefined {
  if (rowValue) {
    return clientDefault && rowValue !== clientDefault
      ? `Override baris (default klien: ${clientDefault})`
      : "Diisi di baris";
  }
  if (isLegacy) return "Baris legacy (tanpa default klien)";
  if (clientDefault) return "Dari default master klien";
  return undefined;
}

function Field({
  label,
  value,
  note,
  tabular,
}: {
  label: string;
  value: string | null | undefined;
  note?: string;
  tabular?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="eyebrow mb-1">{label}</div>
      <div className={`break-words ${tabular ? "tabular-nums" : ""}`}>
        {value || <span className="text-muted">—</span>}
      </div>
      {note && <div className="mt-0.5 text-xs text-muted">{note}</div>}
    </div>
  );
}

function RevisionRow({ item, relation }: { item: PipelineRefRow; relation: string }) {
  return (
    <Link
      href={`/pipeline/${item.id}`}
      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm transition-colors duration-150 ease-out hover:bg-bg/60"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{relation}</span>
          <span className="link font-bold tabular-nums">{item.quo_no || "Tanpa Quo No"}</span>
          <PipelineStatusBadge status={item.status} />
        </div>
        <div className="mt-1 text-xs text-muted">
          {item.project_name || item.klien} · {formatTanggalId(item.quo_date)}
        </div>
      </div>
      <div className="font-bold tabular-nums">{formatRp(item.quo_value)}</div>
    </Link>
  );
}
