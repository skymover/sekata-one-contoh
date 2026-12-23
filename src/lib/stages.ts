// Tahapan project. Alurnya ditentukan parameter project (jenis barang, bisa lebih dari satu,
// + material premium): tahap dari semua jenis barang digabung.
// Progress = jumlah bobot tahap yang sudah tercapai / total bobot alur, tanpa peduli urutan,
// jadi tahap yang jalan paralel atau tertukar (mis. indent duluan baru sampling) tetap wajar.
// Tahap bisa baru "sebagian" (setengah bobot); update terakhir per tahap yang menentukan.

import { hasTeam, type Access, type Team } from "./roles";

/** Alur pengadaan: custom = desain → sampling → produksi; ready = order dari stok; indent = order + tunggu indent. */
export type Supply = "custom" | "ready" | "indent";

export const SUPPLY_LABEL: Record<Supply, string> = {
  ready: "Ready (tinggal order)",
  indent: "Indent (pesan & tunggu)",
  custom: "Produksi (desain, sampling, cetak)",
};

/** Barang jarang di luar daftar ITEMS: nama bebas + alur. */
export type CustomItem = { name: string; supply: Supply };

/** Jenis barang. Tambah jenis baru cukup di sini. */
export const ITEMS = [
  { key: "custom", label: "Custom design", desc: "Desain sendiri: preview, sampling, produksi & cetak", supply: "custom" },
  { key: "general_ready", label: "General ready stock", desc: "Barang katalog yang stoknya ada, tinggal order", supply: "ready" },
  { key: "general_indent", label: "General indent", desc: "Barang katalog yang harus dipesan/indent dulu", supply: "indent" },
  { key: "akustik_panel", label: "Akustik panel", desc: "Panel akustik: order lalu tunggu barang ready", supply: "ready" },
] as const satisfies readonly { key: string; label: string; desc: string; supply: Supply }[];

export type ItemType = (typeof ITEMS)[number]["key"];

export const ITEM_TYPE_LABEL = Object.fromEntries(ITEMS.map((i) => [i.key, i.label])) as Record<ItemType, string>;

export const isItemType = (v: string): v is ItemType => ITEMS.some((i) => i.key === v);

export type FlowParams = { item_types: ItemType[]; custom_items?: CustomItem[]; premium_material: boolean };

const supplies = (p: FlowParams) =>
  new Set([
    ...p.item_types.map((t) => ITEMS.find((i) => i.key === t)?.supply),
    ...(p.custom_items ?? []).map((i) => i.supply),
  ]);

/** Semua nama jenis barang project, termasuk item lain. */
export function itemNames(p: FlowParams) {
  return [...p.item_types.map((t) => ITEM_TYPE_LABEL[t]), ...(p.custom_items ?? []).map((i) => i.name)];
}

export type Stage = {
  key: string;
  label: string;
  /** Bobot terhadap progress. */
  weight: number;
  /** Boleh diulang; hanya dihitung sekali (mis. cek lokasi, sampling). */
  repeatable?: boolean;
  /** Label field tanggal estimasi, kalau tahap ini punya ETA. */
  eta?: string;
  /** Tim yang boleh input tahap ini, selain Sales & superuser (yang boleh semua). */
  by?: Team[];
  /** Tahap ini bisa mengisi rencana tanggal pasang (opsional, tentatif/pasti). */
  plan?: boolean;
  /** Tahap terakhir: project jadi Selesai. */
  done?: boolean;
  /** Bisa dilaporkan baru sebagian (mis. bidang siap sebagian, pasang bertahap). */
  partial?: boolean;
  /** Tahap hanya muncul untuk parameter tertentu. Kosong = semua alur. */
  when?: (p: FlowParams) => boolean;
};

const custom = (p: FlowParams) => supplies(p).has("custom");
const general = (p: FlowParams) => supplies(p).has("ready") || supplies(p).has("indent");

export const STAGES: Stage[] = [
  { key: "survey", label: "Cek & ukur lokasi, cek kesiapan bidang", weight: 5, repeatable: true, partial: true, by: ["spv"] },
  { key: "preview", label: "Develop preview design", weight: 10, partial: true, when: custom, by: ["design"] },
  { key: "sampling", label: "Sampling", weight: 10, repeatable: true, when: custom },
  {
    key: "indent_material",
    label: "Indent material premium",
    weight: 10,
    eta: "Estimasi material tiba",
    when: (p) => custom(p) && p.premium_material,
  },
  { key: "produksi", label: "Sampling approved, masuk produksi", weight: 10, partial: true, when: custom },
  { key: "antrian_cetak", label: "Dalam antrian cetak", weight: 10, eta: "Estimasi tiba di kantor", partial: true, when: custom },
  { key: "order", label: "Order barang", weight: 10, partial: true, when: general },
  {
    key: "indent",
    label: "Menunggu indent",
    weight: 10,
    eta: "Estimasi tiba di kantor",
    when: (p) => supplies(p).has("indent"),
  },
  { key: "ready", label: "Barang ready di kantor", weight: 15, partial: true, by: ["fap"] },
  { key: "cek_bidang", label: "Cek kesiapan bidang ulang", weight: 5, repeatable: true, partial: true, by: ["spv"] },
  { key: "koordinasi", label: "Koordinasi jadwal dengan PIC kantor", weight: 5, repeatable: true, plan: true },
  { key: "pasang", label: "Pemasangan", weight: 15, repeatable: true, partial: true, by: ["spv"] },
  { key: "selesai", label: "Selesai, serah terima", weight: 5, done: true, by: ["spv"] },
];

const BY_KEY = new Map(STAGES.map((s) => [s.key, s]));

export function getStage(key: string | null | undefined) {
  return key ? BY_KEY.get(key) : undefined;
}

/** Alur tahap untuk satu project. Kalau jenis item belum diset, tampilkan tahap umum saja. */
export function stagesFor(p: FlowParams) {
  return STAGES.filter((s) => !s.when || s.when(p));
}

/** Tahap yang boleh di-input user ini. */
export function stagesForUser(p: FlowParams, u: Access) {
  return stagesFor(p).filter((s) => hasTeam(u, "sales") || s.by?.some((t) => hasTeam(u, t)));
}

/** Keadaan satu tahap: baru sebagian, atau beres. Tahap tanpa update = belum. */
export type StageState = "partial" | "done";

export type StageStates = Map<string, StageState>;

/** Update yang menyentuh tahap, urut dari yang terlama. */
export type StageUpdate = { stage: string | null; partial?: boolean | null };

/**
 * Keadaan tiap tahap dari riwayat update: update terakhir per tahap yang menentukan
 * (hari ini Sebagian, besok Beres → beres). Pemasangan hampir selalu tahap akhir, jadi begitu
 * ada update Pemasangan, tahap sebelumnya di alur ikut dianggap beres, kecuali yang terakhir
 * dilaporkan sebagian (mis. pasang tahap 1 sudah, cetak tahap 3 masih jalan).
 */
export function stageStates(p: FlowParams, updates: Iterable<StageUpdate>): StageStates {
  const states: StageStates = new Map();
  for (const u of updates) {
    if (!u.stage) continue;
    states.set(u.stage, u.partial && getStage(u.stage)?.partial ? "partial" : "done");
  }
  if (states.has("pasang") || states.has("selesai")) {
    for (const s of stagesFor(p)) {
      if (s.key === "pasang") break;
      if (!states.has(s.key)) states.set(s.key, "done");
    }
  }
  if (states.get("selesai") === "done") for (const s of stagesFor(p)) states.set(s.key, "done");
  return states;
}

/** Progress (0–100) dari keadaan tahap. Sebagian = setengah bobot. Tahap Selesai = 100. */
export function progressFor(p: FlowParams, states: StageStates) {
  if (states.get("selesai") === "done") return 100;
  const flow = stagesFor(p);
  const total = flow.reduce((a, s) => a + s.weight, 0);
  const got = flow.reduce(
    (a, s) => a + (states.get(s.key) === "done" ? s.weight : states.get(s.key) === "partial" ? s.weight / 2 : 0),
    0,
  );
  return Math.min(99, Math.round((got / total) * 100));
}

/** Label tahap, dengan nomor tahap untuk pemasangan bertahap. */
export function stageLabel(key: string, n?: number, partial?: boolean) {
  const s = BY_KEY.get(key);
  if (!s) return key;
  const label = key === "pasang" && n ? `${s.label} tahap ${n}` : s.label;
  return partial ? `${label} (sebagian)` : label;
}

/** "29 Okt (tentatif)" / "29 Okt ✓ pasti" untuk rencana pasang. */
export function planText(date: string, confirmed: boolean) {
  const d = new Date(date).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  return `${d} ${confirmed ? "✓ pasti" : "(tentatif)"}`;
}
