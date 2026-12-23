import type {
  CekField,
  JenisMaterial,
  RiwayatHasil,
  RiwayatTipe,
  SellPriceKind,
  TanggalPresisi,
} from "./katalog";
import type { PhotoCategory } from "./photo-category";
import type { Team } from "./roles";
import type { CustomItem, ItemType } from "./stages";
import type { BidangDb, SurveyDb } from "./survey";

export type Role = "admin" | "spv";
export type ProjectStatus = "pending" | "ongoing" | "done";

export type Profile = {
  id: string;
  full_name: string;
  /** "admin" = superuser. */
  role: Role;
  teams: Team[];
};

export type DesignTag = { slug: string; label: string; sort: number };

export type Project = {
  id: string;
  name: string;
  client_name: string | null;
  address: string | null;
  notes: string | null;
  public_title: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  status: ProjectStatus;
  progress: number;
  quo_no: string | null;
  ro_no: string | null;
  install_date: string | null;
  install_confirmed: boolean;
  /** Tahap sekarang baru sebagian. */
  stage_partial: boolean;
  spv_ids: string[];
  billing: string | null;
  design_tags: string[];
  item_types: ItemType[];
  custom_items: CustomItem[];
  premium_material: boolean;
  stage: string | null;
  eta: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
};

export type Photo = {
  id: string;
  project_id: string;
  path: string;
  thumb_path: string;
  width: number | null;
  height: number | null;
  taken_at: string | null;
  lat: number | null;
  lng: number | null;
  tags: string[];
  tags_custom: boolean;
  category: PhotoCategory | null;
  ai_tags: string[];
  ai_status: "pending" | "done" | "error" | "skipped";
  tags_reviewed: boolean;
  caption: string | null;
  uploaded_by: string | null;
  created_at: string;
};

/** Kolom foto yang dibaca untuk tampilan (grid, lightbox, editor, review); kolom lain tidak diambil. */
export const PHOTO_COLUMNS = [
  "id",
  "project_id",
  "path",
  "thumb_path",
  "taken_at",
  "tags",
  "category",
  "ai_tags",
  "ai_status",
  "tags_reviewed",
  "caption",
] as const satisfies readonly (keyof Photo)[];

export type PhotoRow = Pick<Photo, (typeof PHOTO_COLUMNS)[number]>;

/** Foto yang sudah dilengkapi signed URL untuk ditampilkan. */
export type PhotoView = PhotoRow & { thumbUrl: string; url: string };

export type StatusUpdate = {
  id: string;
  project_id: string;
  status: ProjectStatus | null;
  progress: number | null;
  stage: string | null;
  eta: string | null;
  confirmed: boolean | null;
  /** Tahap di update ini baru sebagian. */
  partial: boolean;
  billing: string | null;
  edited_at: string | null;
  note: string;
  created_by: string | null;
  created_at: string;
  author: { full_name: string } | null;
};

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  ongoing: "Ongoing",
  pending: "Pending",
  done: "Selesai",
};

export const STATUS_ORDER: ProjectStatus[] = ["ongoing", "pending", "done"];

export type Flag = {
  id: string;
  project_id: string;
  target_type: "update" | "photo";
  target_id: string;
  reason: string;
  assignee: string | null;
  created_at: string;
  project: { name: string } | null;
};

export type SurveyPhoto = {
  id: string;
  bidang_id: string;
  path: string;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  uploaded_by: string | null;
  created_at: string;
};

export type SurveyPhotoView = SurveyPhoto & {
  thumbUrl: string;
  url: string;
};

export type SurveyListItem = SurveyDb & {
  spv: { full_name: string } | null;
  project: { id: string; name: string } | null;
};

export type SurveyBidangDetail = BidangDb & {
  photos: SurveyPhotoView[];
};

export type SurveyDetail = {
  survey: SurveyListItem & { reader: { full_name: string } | null };
  bidang: SurveyBidangDetail[];
};

export type Material = {
  id: string;
  slug: string;
  kode: string;
  nama: string;
  jenis: JenisMaterial | null;
  finish: string | null;
  lebar: string | null;
  cocok: string | null;
  catatan: string | null;
  catatan_internal: string | null;
  item_accurate: string | null;
  cek: CekField[];
  urut: number;
  foto_path: string | null;
  legacy_foto_id: string | null;
  aktif: boolean;
  created_at: string;
  updated_at: string;
};

export type MaterialView = Material & {
  thumbUrl: string | null;
  fotoUrl: string | null;
};

export type MaterialHistoryItem = {
  id: string;
  legacy_id: string | null;
  material_id: string;
  tipe: RiwayatTipe;
  tanggal: string | null;
  tanggal_presisi: TanggalPresisi;
  ro_no: string | null;
  project_id: string | null;
  proyek: string | null;
  varian: string | null;
  ukuran: string | null;
  hasil: RiwayatHasil;
  catatan: string | null;
  perlu_cek: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  project: { id: string; name: string } | null;
  author: { full_name: string } | null;
};

export type MaterialPrice = {
  id: string;
  material_id: string;
  urut: number;
  label: string;
  nilai_teks: string;
  nilai: number | null;
  satuan: string | null;
  sumber: string | null;
  updated_by: string | null;
  updated_at: string;
};

export type SellPriceItem = {
  id: string;
  kind: SellPriceKind;
  material_id: string | null;
  label: string;
  harga: number;
  satuan: string;
  diskon_persen: number;
  min_charge: number | null;
  catatan: string | null;
  aktif: boolean;
  urut: number;
  updated_by: string | null;
  updated_at: string;
  material: { id: string; slug: string; kode: string; nama: string } | null;
};

export type KatalogLinkItem = {
  id: string;
  label: string;
  expires_at: string | null;
  revoked_at: string | null;
  created_by: string | null;
  created_at: string;
  last_used_at: string | null;
  creator: { full_name: string } | null;
};

export type PublicMaterial = {
  slug: string;
  kode: string;
  nama: string;
  jenis: JenisMaterial | null;
  finish: string | null;
  lebar: string | null;
  cocok: string | null;
  catatan: string | null;
  foto_path: string | null;
  thumbUrl: string | null;
  fotoUrl: string | null;
};

export type PublicRiwayat = {
  material: string;
  tipe: RiwayatTipe;
  bulan: string | null;
  varian: string | null;
  ukuran: string | null;
  hasil: RiwayatHasil;
};

// ---------------------------------------------------------------------------
// Modul Pipeline + Laporan (fase cermin, baca-saja)
// ---------------------------------------------------------------------------

export type PipelineTahap = "calon_klien" | "penawaran_terkirim" | "diproses" | "batal_lost";
export type PipelineTahapEfektif = PipelineTahap | "batal_lost_auto" | "direvisi";
export type PipelineStatus = "Aktif" | "Diproses" | "Batal/Lost" | "Direvisi";
export type PipelineIdle = "kuning" | "merah" | "abu";
export type SalesBucket = "Raka" | "Dimas" | "Joint (ES)";

export type PipelineCalcRow = {
  id: string;
  tahap: PipelineTahap;
  tgl: string;
  pic: string;
  sales: SalesBucket;
  klien: string;
  client_id: string;
  source: string | null;
  interest: string | null;
  project_name: string | null;
  last_fu: string | null;
  catatan: string | null;
  quo_no: string | null;
  quo_date: string | null;
  quo_value: number | null;
  company: string | null;
  legacy_id: string | null;
  revisi_dari: string | null;
  so_date: string | null;
  project_id: string | null;
  owner_id: string | null;
  import_batch_id: string | null;
  sheet_row: number | null;
  needs_review: boolean;
  hari_diam: number | null;
  direvisi: boolean;
  tahap_efektif: PipelineTahapEfektif;
  status: PipelineStatus;
  idle: PipelineIdle | null;
  perlu_fu: boolean;
  client_status_eff: "New" | "Existing" | null;
  client_type_eff: string | null;
  consultant_eff: string | null;
  project_type_eff: string | null;
  termin_eff: number | null;
  tgl_so_eff: string | null;
  periode_tgl: number | null;
  periode_quo: number | null;
  periode_so: number | null;
  cek: string[];
};

export type PipelineRawOverrides = {
  client_status: "New" | "Existing" | null;
  client_type: string | null;
  consultant_id: string | null;
  consultant: { id: string; name: string } | null;
  project_type: string | null;
  termin: number | null;
  nama_asli: string | null;
  accurate_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PipelineClientDetail = {
  id: string;
  name: string;
  initial_status: "New" | "Existing";
  default_client_type: string | null;
  default_project_type: string | null;
  default_termin: number | null;
  peran: string | null;
  notes: string | null;
  from_master: boolean;
  default_consultant: { id: string; name: string } | null;
};

export type PipelineFollowupItem = {
  id: string;
  pipeline_id: string;
  tgl: string;
  kind: "fu" | "accurate_sync" | "catatan";
  note: string | null;
  created_at: string;
  author: { full_name: string } | null;
};

export type PipelineLinkedProject = {
  id: string;
  name: string;
  status: ProjectStatus;
  quo_no: string | null;
  ro_no: string | null;
};

export type PipelineRefRow = {
  id: string;
  quo_no: string | null;
  quo_date: string | null;
  quo_value: number | null;
  klien: string;
  project_name: string | null;
  status: PipelineStatus;
  tahap_efektif: PipelineTahapEfektif;
  revisi_dari: string | null;
};

export type PipelineDetail = {
  row: PipelineCalcRow;
  raw: PipelineRawOverrides | null;
  client: PipelineClientDetail | null;
  project: PipelineLinkedProject | null;
  followups: PipelineFollowupItem[];
  revisiAsal: PipelineRefRow[];
  revisiPenerus: PipelineRefRow[];
};

export type PipelineBatchInfo = {
  label: string;
  snapshot_at: string;
};

export type Laporan1bRow = {
  periode: number;
  penawaran: number;
  diproses: number;
  batal_lost: number;
  terbuka: number;
  pct_berhasil: number | null;
  nilai_batal_lost: number;
  nilai_terbuka: number;
};

export type AgentTokenItem = {
  id: string;
  label: string;
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
};
