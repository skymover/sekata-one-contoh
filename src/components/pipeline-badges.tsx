import {
  IDLE_STYLE,
  STATUS_STYLE,
  TAHAP_LABEL,
  formatTimestampWIB,
  idleVisual,
} from "@/lib/pipeline";
import type {
  PipelineBatchInfo,
  PipelineIdle,
  PipelineStatus,
  PipelineTahapEfektif,
} from "@/lib/types";

export function PipelineStatusBadge({ status }: { status: PipelineStatus }) {
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.Aktif;
  return (
    <span className={`badge ${s.badge}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}

export function TahapBadge({ tahap }: { tahap: PipelineTahapEfektif }) {
  const badgeClass =
    tahap === "diproses"
      ? STATUS_STYLE.Diproses.badge
      : tahap === "batal_lost" || tahap === "batal_lost_auto"
        ? STATUS_STYLE["Batal/Lost"].badge
        : tahap === "direvisi"
          ? STATUS_STYLE.Direvisi.badge
          : STATUS_STYLE.Aktif.badge;
  const dotClass =
    tahap === "diproses"
      ? STATUS_STYLE.Diproses.dot
      : tahap === "batal_lost" || tahap === "batal_lost_auto"
        ? STATUS_STYLE["Batal/Lost"].dot
        : tahap === "direvisi"
          ? STATUS_STYLE.Direvisi.dot
          : STATUS_STYLE.Aktif.dot;

  return (
    <span className={`badge ${badgeClass}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${dotClass}`} />
      {TAHAP_LABEL[tahap] ?? tahap}
    </span>
  );
}

export function IdleBadge({
  hariDiam,
  idle,
  showNormal = true,
}: {
  hariDiam: number | null;
  idle: PipelineIdle | null;
  showNormal?: boolean;
}) {
  const style = idleVisual(hariDiam, idle);
  if (!style || hariDiam === null) {
    return <span className="text-xs text-muted tabular-nums">—</span>;
  }
  if (!showNormal && idle === null) {
    return <span className="text-xs text-ink tabular-nums">{hariDiam} hr</span>;
  }
  const label = idle ? `${hariDiam} hr` : `${hariDiam} hr`;
  return (
    <span
      title={`${hariDiam} hari diam (${IDLE_STYLE[idle ?? "normal"].label})`}
      className={`badge tabular-nums ${style.badge}`}
    >
      <span aria-hidden className={`h-2 w-2 rounded-full ${style.dot}`} />
      {label}
    </span>
  );
}

export function CekAlertIcon({ cek }: { cek: string[] }) {
  if (!cek || cek.length === 0) return null;
  const ringkasan = cek.join(" · ");
  return (
    <span
      title={`Perlu dicek (${cek.length}): ${ringkasan}`}
      aria-label={`Perlu dicek (${cek.length}): ${ringkasan}`}
      className="inline-flex items-center gap-1 rounded-full border border-pending/40 bg-pending/10 px-2 py-0.5 text-xs font-bold text-pending-ink tabular-nums"
    >
      <svg
        viewBox="0 0 24 24"
        width={14}
        height={14}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M12 9v4m0 4h.01" />
        <path d="M10.3 3.8 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0z" />
      </svg>
      <span>{cek.length}</span>
    </span>
  );
}

export function MirrorBanner({
  batch,
  fapOnly = false,
}: {
  batch: PipelineBatchInfo | null;
  fapOnly?: boolean;
}) {
  const syncText = batch
    ? `Cermin sheet Reporting v2 (sinkron ${formatTimestampWIB(batch.snapshot_at)}). Input tetap di sheet sampai cutover.`
    : "Cermin sheet Reporting v2. Input tetap di sheet sampai cutover.";

  return (
    <div className="space-y-2">
      <div className="card border-gold-400/60 bg-card px-4 py-3 text-sm text-ink">
        <span className="font-bold text-gold-700">Fase cermin (baca-saja)</span>
        <span className="mx-2 text-muted">·</span>
        <span>{syncText}</span>
      </div>
      {fapOnly && (
        <div className="card border-ongoing/30 bg-ongoing/10 px-4 py-2.5 text-sm text-ink">
          Kamu melihat baris <b>Diproses</b> saja (akses tim FAP untuk keperluan tagihan).
        </div>
      )}
    </div>
  );
}
