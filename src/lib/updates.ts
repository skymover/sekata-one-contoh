import { BILLING_LABEL } from "./roles";
import { stageLabel } from "./stages";
import { STATUS_LABEL, type StatusUpdate } from "./types";

/** Judul singkat satu update: tahap, tagihan, atau perubahan status. */
export function updateHeadline(u: StatusUpdate, pasangNo?: number) {
  if (u.stage) return stageLabel(u.stage, pasangNo, u.partial);
  if (u.billing) return `Tagihan: ${BILLING_LABEL[u.billing] ?? u.billing}`;
  if (u.status) return `Status: ${STATUS_LABEL[u.status]}`;
  return null;
}
