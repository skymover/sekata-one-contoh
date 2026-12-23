import { STATUS_LABEL, type ProjectStatus } from "@/lib/types";

// Warna status di titik, border, dan latar; teks tetap charcoal supaya kontrasnya aman (pending di putih < 4.5:1).
const COLORS: Record<ProjectStatus, { badge: string; dot: string }> = {
  ongoing: { badge: "border-ongoing/30 bg-ongoing/10", dot: "bg-ongoing" },
  pending: { badge: "border-pending/40 bg-pending/10", dot: "bg-pending" },
  done: { badge: "border-done/30 bg-done/10", dot: "bg-done" },
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span className={`badge text-ink ${COLORS[status].badge}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${COLORS[status].dot}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-accent" style={{ width: `${value}%` }} />
    </div>
  );
}
