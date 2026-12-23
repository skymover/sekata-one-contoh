import {
  CEK_LABEL,
  RIWAYAT_HASIL_LABEL,
  type CekField,
  type RiwayatHasil,
} from "@/lib/katalog";

const HASIL_STYLE: Record<RiwayatHasil, { badge: string; dot: string }> = {
  disetujui: { badge: "border-done/30 bg-done/10", dot: "bg-done" },
  dipakai: { badge: "border-ongoing/30 bg-ongoing/10", dot: "bg-ongoing" },
  menunggu: { badge: "border-pending/40 bg-pending/10", dot: "bg-pending" },
  tidak_dipilih: { badge: "border-red-300 bg-red-50", dot: "bg-red-600" },
  info: { badge: "border-line bg-bg", dot: "bg-muted" },
};

export function RiwayatHasilBadge({ hasil }: { hasil: RiwayatHasil }) {
  const s = HASIL_STYLE[hasil] ?? HASIL_STYLE.info;
  return (
    <span className={`badge text-ink ${s.badge}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${s.dot}`} />
      {RIWAYAT_HASIL_LABEL[hasil] ?? hasil}
    </span>
  );
}

export function PerluDicekBadge({ cek }: { cek: CekField[] }) {
  if (!cek.length) return null;
  const fields = cek.map((c) => CEK_LABEL[c] ?? c).join(", ");
  return (
    <span
      title={`Perlu dicek: ${fields}`}
      className="badge border-pending/40 bg-pending/10 font-bold text-pending-ink"
    >
      Perlu dicek ({cek.length})
    </span>
  );
}
