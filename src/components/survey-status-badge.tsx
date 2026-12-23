import { SURVEY_STATUS_LABEL, type SurveyStatus } from "@/lib/survey";

const COLORS: Record<SurveyStatus, { badge: string; dot: string }> = {
  baru: { badge: "border-pending/40 bg-pending/10", dot: "bg-pending" },
  dibaca: { badge: "border-ongoing/30 bg-ongoing/10", dot: "bg-ongoing" },
  quo: { badge: "border-done/30 bg-done/10", dot: "bg-done" },
};

export function SurveyStatusBadge({ status }: { status: SurveyStatus }) {
  return (
    <span className={`badge text-ink ${COLORS[status].badge}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${COLORS[status].dot}`} />
      {SURVEY_STATUS_LABEL[status]}
    </span>
  );
}
