"use client";

import { useTransition } from "react";
import { setProjectStatus } from "@/actions/projects";
import { STATUS_LABEL, STATUS_ORDER, type ProjectStatus } from "@/lib/types";

/** Ganti status project langsung dari kartu (admin). */
export function StatusSelect({ id, status }: { id: string; status: ProjectStatus }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Ubah status"
      value={status}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value as ProjectStatus;
        start(() => setProjectStatus(id, next));
      }}
      className="input w-auto shrink-0 px-2 py-1"
    >
      {STATUS_ORDER.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABEL[s]}
        </option>
      ))}
    </select>
  );
}
