import type { ProjectStatus } from "@/lib/types";

export type MapProject = {
  id: string;
  name: string;
  city: string | null;
  status: ProjectStatus;
  progress: number;
  lat: number;
  lng: number;
  photoCount: number;
  thumbs: string[];
};

// Leaflet menulis warna ke atribut SVG, jadi harus hex (var() CSS tidak jalan). Samakan dengan globals.css.
export const STATUS_COLOR: Record<ProjectStatus, string> = {
  ongoing: "#2563eb",
  pending: "#c27a0e",
  done: "#15803d",
};

/** Titik yang sedang dipilih di LocationPicker: charcoal brand. */
export const PICK_COLOR = "#3a3a3c";

/** Pusat default: Jakarta. */
export const DEFAULT_CENTER: [number, number] = [-6.2, 106.82];
