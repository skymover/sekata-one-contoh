"use client";

import { useState, useTransition } from "react";
import { deleteSurvey, linkSurveyProject, markSurveyRead, setSurveyQuo } from "@/actions/surveys";
import { ProjectPicker, type PickerOption } from "@/components/project-picker";
import type { SurveyAccess, SurveyStatus } from "@/lib/survey";

export function SurveyActions({
  surveyId,
  proyek,
  status,
  initialQuoNo,
  initialProjectId,
  access,
  projectOptions,
}: {
  surveyId: string;
  proyek: string;
  status: SurveyStatus;
  initialQuoNo: string | null;
  initialProjectId: string | null;
  access: SurveyAccess;
  projectOptions: PickerOption[];
}) {
  const [quoNo, setQuoNo] = useState(initialQuoNo ?? "");
  const [projectId, setProjectId] = useState(initialProjectId ?? "");
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!access.review && !access.remove) return null;

  function run(fn: () => Promise<{ error?: string }>, okText: string) {
    setFeedback(null);
    start(async () => {
      const res = await fn();
      if (res?.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "ok", text: okText });
      }
    });
  }

  return (
    <section className="space-y-4">
      <h2 className="section-title">Tindak lanjut</h2>

      {feedback && (
        <p
          aria-live="polite"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-done/30 bg-done/10 text-ink"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {access.review && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="card space-y-4 p-4">
            {status === "baru" && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                <div className="text-sm">
                  <div className="font-bold">Tandai sudah dibaca</div>
                  <div className="text-xs text-muted">Menandakan sales sudah meninjau hasil survey.</div>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => markSurveyRead(surveyId), "Survey ditandai dibaca.")}
                  className="btn-ghost"
                >
                  {pending ? "Memproses…" : "Tandai dibaca"}
                </button>
              </div>
            )}

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => setSurveyQuo(surveyId, quoNo), "Nomor QUO tersimpan.");
              }}
            >
              <div>
                <label className="label" htmlFor="survey-quo-no">
                  No. QUO (set status Sudah QUO)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="survey-quo-no"
                    name="quo_no"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    className="input flex-1 tabular-nums"
                    placeholder="QUO/SKT/2611-001…"
                    value={quoNo}
                    disabled={pending}
                    onChange={(e) => setQuoNo(e.target.value)}
                  />
                  <button type="submit" disabled={pending || !quoNo.trim()} className="btn-primary shrink-0">
                    {pending ? "Menyimpan…" : "Simpan No. QUO"}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <form
            className="card space-y-3 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => linkSurveyProject(surveyId, projectId || null),
                projectId ? "Survey ditautkan ke project." : "Tautan project dilepas.",
              );
            }}
          >
            <div>
              <label className="label" htmlFor="survey-project-link">
                Tautkan ke project (opsional)
              </label>
              <ProjectPicker
                id="survey-project-link"
                options={projectOptions}
                value={projectId}
                onChange={setProjectId}
                disabled={pending}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={pending} className="btn-ghost">
                {pending ? "Menyimpan…" : projectId ? "Simpan tautan project" : "Kosongkan tautan"}
              </button>
              {projectId && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setProjectId("");
                    run(() => linkSurveyProject(surveyId, null), "Tautan project dilepas.");
                  }}
                  className="btn-ghost text-muted"
                >
                  Lepas tautan
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {access.remove && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-red-200 p-4">
          <p className="text-sm text-ink">Hapus survey beserta semua bidang dan fotonya. Tidak bisa dibatalkan.</p>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Hapus survey "${proyek}" beserta semua bidang dan fotonya?`)) return;
              setFeedback(null);
              start(async () => {
                const res = await deleteSurvey(surveyId);
                if (res?.error) setFeedback({ type: "error", text: res.error });
              });
            }}
            className="btn border border-red-300 text-red-700 hover:bg-red-50"
          >
            {pending ? "Menghapus…" : "Hapus survey"}
          </button>
        </div>
      )}
    </section>
  );
}
