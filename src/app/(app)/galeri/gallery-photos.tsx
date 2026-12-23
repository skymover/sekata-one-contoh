"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { loadGalleryPhotos } from "@/actions/photos";
import type { PhotoEditContext } from "@/components/photo-editor";
import { PhotoGrid, type PhotoFlag } from "@/components/photo-grid";
import type { PhotoView } from "@/lib/types";

type Page = { photos: PhotoView[]; more: boolean };

/** Grid galeri + "Muat lagi": halaman pertama dari server, halaman berikutnya lewat server action. */
export function GalleryPhotos({
  firstPage,
  tag,
  kat,
  ...grid
}: {
  firstPage: Page;
  tag?: string;
  kat?: string;
  tagLabels: Record<string, string>;
  projectNames: Record<string, string>;
  flags: Record<string, PhotoFlag>;
  edit?: PhotoEditContext;
  userId: string;
}) {
  // Foto hasil "Muat lagi", urut seperti di server sesudah halaman pertama. null = belum pernah muat lagi.
  const [extra, setExtra] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  const loadMore = () =>
    start(async () => {
      const offset = firstPage.photos.length + (extra?.photos.length ?? 0);
      try {
        const next = await loadGalleryPhotos({ tag, kat }, offset);
        setExtra((cur) => ({ photos: [...(cur?.photos ?? []), ...next.photos], more: next.more }));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });

  // Habis edit/hapus foto, server hanya me-refresh halaman pertama. Foto hasil "Muat lagi"
  // ikut dimuat ulang (jumlahnya sama) supaya tidak basi.
  const extraCount = useRef(0);
  useEffect(() => {
    extraCount.current = extra?.photos.length ?? 0;
  }, [extra]);
  useEffect(() => {
    const count = extraCount.current;
    if (!count) return;
    let stale = false;
    loadGalleryPhotos({ tag, kat }, firstPage.photos.length, count).then(
      (page) => {
        // Kalau sementara itu sudah "Muat lagi", hasil ini sudah tidak cocok: abaikan.
        if (!stale) setExtra((cur) => (cur?.photos.length === count ? page : cur));
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [firstPage, tag, kat]);

  // Foto yang baru masuk di antara dua kali muat bisa terambil dua kali; tampilkan sekali saja.
  const photos = useMemo(() => {
    if (!extra) return firstPage.photos;
    const seen = new Set<string>();
    return [...firstPage.photos, ...extra.photos].filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [firstPage, extra]);
  const more = extra ? extra.more : firstPage.more;

  return (
    <>
      <PhotoGrid photos={photos} {...grid} />
      {more && (
        <div className="flex flex-col items-center gap-1">
          <button type="button" className="btn-ghost border border-line" disabled={pending} onClick={loadMore}>
            {pending ? "Memuat…" : "Muat lagi"}
          </button>
          {failed && (
            <p role="alert" className="text-sm text-red-700">
              Gagal memuat foto. Coba lagi.
            </p>
          )}
        </div>
      )}
    </>
  );
}
