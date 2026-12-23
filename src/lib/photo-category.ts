// Kategori foto. Urutan = urutan tampil di halaman project.

export type PhotoCategory = "before" | "bidang" | "design" | "material" | "after";

export const PHOTO_CATEGORIES: { key: PhotoCategory; label: string }[] = [
  { key: "before", label: "Before" },
  { key: "bidang", label: "Note bidang" },
  { key: "design", label: "Preview desain" },
  { key: "material", label: "Cetakan / material" },
  { key: "after", label: "After" },
];

/** Hanya foto After & Preview desain yang diberi tag desain (portofolio); kategori lain tanpa tag. */
export const TAGGED_CATEGORIES: PhotoCategory[] = ["after", "design"];

export function isTagged(category: PhotoCategory | null | undefined): boolean {
  return TAGGED_CATEGORIES.includes(category as PhotoCategory);
}

export const CATEGORY_LABEL = Object.fromEntries(
  PHOTO_CATEGORIES.map((c) => [c.key, c.label]),
) as Record<PhotoCategory, string>;

/** Filter galeri: satu kategori, atau "before-after" untuk keduanya. */
export function categoryFilter(value: string | undefined): PhotoCategory[] | undefined {
  if (value === "before-after") return ["before", "after"];
  return PHOTO_CATEGORIES.some((c) => c.key === value) ? [value as PhotoCategory] : undefined;
}

export function isCategory(value: unknown): value is PhotoCategory {
  return PHOTO_CATEGORIES.some((c) => c.key === value);
}
