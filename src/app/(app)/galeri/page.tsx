import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import {
  GALLERY_PAGE,
  getDesignTags,
  getOpenFlags,
  getPhotoPage,
  getProjectOptions,
  getProjects,
  photoFlags,
} from "@/lib/data";
import { categoryFilter, PHOTO_CATEGORIES } from "@/lib/photo-category";
import { isSuperuser } from "@/lib/roles";
import { GalleryPhotos } from "./gallery-photos";

export const metadata: Metadata = { title: "Galeri portofolio" };

export default function GaleriPage({ searchParams }: PageProps<"/galeri">) {
  return (
    <>
      <PageHeader title="Galeri portofolio" subtitle="Filter berdasarkan kategori foto dan jenis desain." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        {searchParams.then((sp) => (
          <Gallery
            tag={typeof sp.tag === "string" ? sp.tag : undefined}
            kat={typeof sp.kat === "string" ? sp.kat : undefined}
          />
        ))}
      </Suspense>
    </>
  );
}

const CATEGORY_CHIPS = [
  ...PHOTO_CATEGORIES.map((c) => ({ value: c.key as string, label: c.label })),
  { value: "before-after", label: "Before & after" },
];

async function Gallery({ tag, kat }: { tag?: string; kat?: string }) {
  const categories = categoryFilter(kat);
  const [user, tags, firstPage, projects, flags] = await Promise.all([
    getCurrentUser(),
    getDesignTags(),
    getPhotoPage({ tag, categories }, 0, GALLERY_PAGE),
    getProjects(),
    getOpenFlags(),
  ]);
  const flagMap = photoFlags(flags);
  // Superuser bisa flag & koreksi foto langsung dari galeri; pengisi bisa membetulkan foto yang di-flag.
  const fixer = isSuperuser(user) || Object.values(flagMap).some((f) => f.assignee === user.id);
  const edit = fixer
    ? {
        superuser: isSuperuser(user),
        tags,
        projects: await getProjectOptions(projects),
      }
    : undefined;
  const tagLabels = Object.fromEntries(tags.map((t) => [t.slug, t.label]));
  const projectNames = Object.fromEntries(projects.map((p) => [p.id, p.name]));

  // Kedua filter bisa digabung; link mempertahankan filter yang lain.
  const href = (next: { tag?: string; kat?: string }) => {
    const sp = new URLSearchParams();
    const t = "tag" in next ? next.tag : tag;
    const k = "kat" in next ? next.kat : categories && kat;
    if (k) sp.set("kat", k);
    if (t) sp.set("tag", t);
    const qs = sp.toString();
    return qs ? `/galeri?${qs}` : "/galeri";
  };

  return (
    <div className="space-y-4">
      {/* Kategori = charcoal, jenis desain = emas: dua filter tetap beda warna. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
        <FilterChip href={href({ kat: undefined })} on={!categories} tone="ink">
          Semua kategori
        </FilterChip>
        {CATEGORY_CHIPS.map((c) => (
          <FilterChip key={c.value} href={href({ kat: c.value })} on={Boolean(categories && kat === c.value)} tone="ink">
            {c.label}
          </FilterChip>
        ))}
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
        <FilterChip href={href({ tag: undefined })} on={!tag} tone="gold">
          Semua desain
        </FilterChip>
        {tags.map((t) => (
          <FilterChip key={t.slug} href={href({ tag: t.slug })} on={tag === t.slug} tone="gold">
            {t.label}
          </FilterChip>
        ))}
      </div>
      {/* key: ganti filter = mulai lagi dari halaman pertama. */}
      <GalleryPhotos
        key={`${kat ?? ""}|${tag ?? ""}`}
        firstPage={firstPage}
        tag={tag}
        kat={kat}
        tagLabels={tagLabels}
        projectNames={projectNames}
        flags={flagMap}
        edit={edit}
        userId={user.id}
      />
    </div>
  );
}

function FilterChip({
  href,
  on,
  tone,
  children,
}: {
  href: string;
  on: boolean;
  tone: "ink" | "gold";
  children: ReactNode;
}) {
  const active = tone === "ink" ? "border-ink bg-ink text-bg" : "border-gold-400 bg-gold-400 text-charcoal";
  return (
    <Link href={href} aria-current={on ? "true" : undefined} className={`chip shrink-0 focus-visible:-outline-offset-2 ${on ? active : "hover:bg-bg"}`}>
      {children}
    </Link>
  );
}
