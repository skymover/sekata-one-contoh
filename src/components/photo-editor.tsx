"use client";

import { useState, useTransition } from "react";
import { deletePhoto, editPhoto } from "@/actions/photos";
import { FlagIcon } from "@/components/icons";
import { ProjectPicker, type PickerOption } from "@/components/project-picker";
import { isTagged, PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/photo-category";
import type { DesignTag, PhotoView } from "@/lib/types";

/** Data yang dibutuhkan untuk membetulkan foto dari lightbox. */
export type PhotoEditContext = {
  superuser: boolean;
  tags: DesignTag[];
  projects: PickerOption[];
};

/**
 * Panel koreksi foto. Superuser: kategori, tag desain, pindah project, hapus.
 * Pengisi yang fotonya di-flag: kategori, pindah project, hapus (tag tetap urusan superuser).
 */
export function PhotoEditor({
  photo,
  ctx,
  flagReason,
}: {
  photo: PhotoView;
  ctx: PhotoEditContext;
  flagReason?: string;
}) {
  const [category, setCategory] = useState<PhotoCategory | null>(photo.category);
  const [projectId, setProjectId] = useState(photo.project_id);
  const [tags, setTags] = useState<string[]>(photo.tags);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Tag dikirim hanya kalau diubah; kalau tidak, foto tetap ikut tag desain project.
  const tagsChanged = tags.length !== photo.tags.length || tags.some((t) => !photo.tags.includes(t));

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });

  return (
    <div className={`card space-y-3 p-3 text-ink ${pending ? "opacity-60" : ""}`}>
      {flagReason && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <FlagIcon width={16} height={16} className="mr-1.5 inline-block align-[-3px]" />
          {flagReason}
          {!ctx.superuser && (
            <span className="block text-xs text-red-700">
              Betulkan kategori / project di bawah lalu Simpan, atau Hapus kalau fotonya salah.
            </span>
          )}
        </p>
      )}
      <div>
        <div className="label">Kategori</div>
        <div className="flex flex-wrap gap-2">
          {PHOTO_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={category === c.key}
              onClick={() => setCategory(c.key)}
              className={`chip ${category === c.key ? "border-ink bg-ink text-bg" : "hover:bg-bg"}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {ctx.superuser && isTagged(category) && (
        <div>
          <div className="label">Tag desain</div>
          <div className="flex flex-wrap gap-2">
            {ctx.tags.map((t) => {
              const on = tags.includes(t.slug);
              return (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTags((s) => (on ? s.filter((x) => x !== t.slug) : [...s, t.slug]))}
                  className={`chip ${on ? "border-gold-400 bg-gold-400 text-charcoal" : "hover:bg-bg"}`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <details open={projectId !== photo.project_id}>
        <summary className="py-3 text-sm text-muted">Pindah ke project lain</summary>
        <div className="mt-1.5">
          <ProjectPicker options={ctx.projects} value={projectId} onChange={setProjectId} />
        </div>
      </details>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={pending}
          onClick={() =>
            run(() =>
              editPhoto(photo.id, { category, projectId, tags: ctx.superuser && tagsChanged ? tags : undefined }),
            )
          }
        >
          Simpan
        </button>
        <button
          type="button"
          className="btn ml-auto px-3 text-red-700 hover:bg-red-50"
          disabled={pending}
          onClick={() => {
            if (window.confirm("Hapus foto ini?")) run(() => deletePhoto(photo.id));
          }}
        >
          Hapus foto
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
