"use client";

import { useState, useTransition } from "react";
import { deletePhoto, reviewPhoto, tagPhoto } from "@/actions/photos";
import { isTagged, PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/photo-category";
import type { DesignTag, PhotoView } from "@/lib/types";

export function ReviewCard({
  photo,
  tags,
  projectName,
}: {
  photo: PhotoView;
  tags: DesignTag[];
  projectName: string;
}) {
  const [selected, setSelected] = useState<string[]>(photo.tags.length ? photo.tags : photo.ai_tags);
  const [caption, setCaption] = useState(photo.caption ?? "");
  const [category, setCategory] = useState<PhotoCategory | null>(photo.category);
  const [pending, start] = useTransition();
  const [aiMsg, setAiMsg] = useState<string | null>(null);

  const toggle = (slug: string) =>
    setSelected((s) => (s.includes(slug) ? s.filter((t) => t !== slug) : [...s, slug]));

  return (
    <div className={`card overflow-hidden ${pending ? "opacity-60" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.thumbUrl} alt="" className="aspect-[4/3] w-full object-cover" />
      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between text-xs text-muted">
          <span className="truncate">{projectName}</span>
          <span>
            {photo.ai_status === "done" && "saran AI ✓"}
            {photo.ai_status === "error" && "AI gagal"}
            {photo.ai_status === "pending" && "AI belum jalan"}
            {photo.ai_status === "skipped" && "tag manual"}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {PHOTO_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={category === c.key}
              onClick={() => setCategory(category === c.key ? null : c.key)}
              className={`chip ${category === c.key ? "border-ink bg-ink text-bg" : "hover:bg-bg"}`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {isTagged(category) && (
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => {
              const on = selected.includes(t.slug);
              const fromAi = photo.ai_tags.includes(t.slug);
              return (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(t.slug)}
                  className={`chip ${on ? "border-gold-400 bg-gold-400 text-charcoal" : "hover:bg-bg"} ${
                    fromAi && !on ? "border-dashed border-gold-600" : ""
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        )}
        <input
          className="input"
          aria-label="Caption"
          placeholder="Caption (opsional)"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn-primary"
            disabled={pending}
            onClick={() => start(() => reviewPhoto(photo.id, selected, caption, category))}
          >
            Simpan
          </button>
          {photo.ai_status !== "done" && photo.ai_status !== "skipped" && (
            <button
              className="btn-ghost"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await tagPhoto(photo.id);
                  if (r.tags) setSelected(r.tags);
                  setAiMsg(r.error ?? null);
                })
              }
            >
              Minta saran AI
            </button>
          )}
          <button
            className="btn ml-auto px-3 text-red-700 hover:bg-red-50"
            disabled={pending}
            onClick={() => {
              if (window.confirm("Hapus foto ini?"))
                start(async () => {
                  await deletePhoto(photo.id);
                });
            }}
          >
            Hapus
          </button>
        </div>
        {aiMsg && (
          <p role="alert" className="text-sm text-red-700">
            {aiMsg}
          </p>
        )}
      </div>
    </div>
  );
}
