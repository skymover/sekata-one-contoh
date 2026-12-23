"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { postStatusUpdate } from "@/actions/projects";
import { PartialToggle } from "@/components/partial-toggle";
import { ProjectPicker } from "@/components/project-picker";
import { isSuperuser, type Access } from "@/lib/roles";
import { getStage, stagesForUser, type FlowParams, type StageState } from "@/lib/stages";

type FlowProject = FlowParams & {
  id: string;
  name: string;
  stage: string | null;
  /** Keadaan tahap yang sudah ada update-nya. */
  states?: Record<string, StageState>;
  search?: string;
};

export function StatusUpdateForm({
  projects,
  project,
  user,
}: {
  projects?: FlowProject[];
  project?: FlowProject;
  user: Access;
}) {
  const [state, action, pending] = useActionState(postStatusUpdate, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [projectId, setProjectId] = useState(project?.id ?? "");
  const [stageKey, setStageKey] = useState("");
  const [partial, setPartial] = useState(false);
  const [seenState, setSeenState] = useState(state);

  // Kosongkan pilihan tahap setelah terkirim (disesuaikan saat render, bukan di effect).
  if (state !== seenState) {
    setSeenState(state);
    if (state?.ok) {
      setStageKey("");
      setPartial(false);
    }
  }

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  const current = project ?? projects?.find((p) => p.id === projectId);
  const flow = current ? stagesForUser(current, user) : [];
  const states = current?.states ?? {};
  const stage = getStage(stageKey);

  return (
    <form ref={formRef} id="update" action={action} className="card scroll-mt-20 space-y-3 p-4">
      <div className="text-sm font-bold">Kirim update</div>
      {project ? (
        <input type="hidden" name="project_id" value={project.id} />
      ) : (
        <ProjectPicker
          name="project_id"
          required
          value={projectId}
          onChange={(id) => {
            setProjectId(id);
            setStageKey("");
            setPartial(false);
          }}
          options={(projects ?? []).map((p) => ({ id: p.id, label: p.name, search: p.search ?? "" }))}
        />
      )}
      <select
        name="stage"
        aria-label="Tahap"
        className="input"
        value={stageKey}
        disabled={!current}
        onChange={(e) => {
          setStageKey(e.target.value);
          setPartial(false);
        }}
      >
        <option value="">Hanya catatan (tahap tetap)</option>
        {flow.map((s) => (
          <option key={s.key} value={s.key}>
            {states[s.key] === "done" ? "✓ " : states[s.key] === "partial" ? "◐ " : ""}
            {s.label}
            {s.repeatable ? " (bisa berulang)" : ""}
          </option>
        ))}
      </select>
      {current && current.item_types.length === 0 && !current.custom_items?.length && isSuperuser(user) && (
        <p className="text-xs text-pending-ink">
          Jenis barang project belum diset, jadi tahap produksi belum muncul. Atur di Edit project.
        </p>
      )}
      {stage?.partial && <PartialToggle name="partial" value={partial} onChange={setPartial} />}
      {stage?.done && (
        <p className="text-xs text-muted">Wajib sudah ada minimal 1 foto kategori After di project ini.</p>
      )}
      {stage?.eta && (
        <div>
          <label className="label" htmlFor="eta">
            {stage.eta}
          </label>
          <input id="eta" name="eta" type="date" className="input" />
        </div>
      )}
      {stage?.plan && (
        <div className="space-y-1.5">
          <label className="label" htmlFor="eta">
            Rencana pasang (boleh kosong, bisa diubah lagi nanti)
          </label>
          <input id="eta" name="eta" type="date" className="input" />
          <label className="check-row">
            <input type="checkbox" name="confirmed" /> Jadwal sudah pasti
          </label>
        </div>
      )}
      <textarea
        name="note"
        aria-label="Catatan"
        rows={2}
        placeholder={
          partial ? "Apa yang sudah & yang belum, mis. Lt. 1-2 siap, Lt. 3 belum diplester." : "Mis. Bidang masih basah, cek ulang minggu depan."
        }
        className="input"
      />
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Mengirim…" : "Kirim"}
        </button>
        {state?.error && (
          <span role="alert" className="text-sm text-red-700">
            {state.error}
          </span>
        )}
        {state?.ok && <span className="text-sm text-done">{state.ok}</span>}
      </div>
    </form>
  );
}
