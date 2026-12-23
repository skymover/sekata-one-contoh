// Hak akses. role "admin" = superuser (semua). Selain itu, hak datang dari tim (boleh lebih dari satu).
// Semua orang boleh MELIHAT semua tahap; yang dibatasi hanya INPUT.

export type Team = "spv" | "design" | "fap" | "sales" | "boss" | "management" | "operational" | "developer";

export const TEAMS: { key: Team; label: string; desc: string }[] = [
  { key: "spv", label: "SPV lapangan", desc: "cek lokasi, cek bidang, pemasangan, selesai" },
  { key: "design", label: "Design", desc: "preview desain" },
  { key: "fap", label: "FAP", desc: "barang ready, tagihan" },
  { key: "sales", label: "Sales", desc: "semua tahap & data project" },
  { key: "boss", label: "Owner", desc: "semua fitur kecuali menu developer" },
  { key: "management", label: "Management", desc: "semua fitur kecuali menu developer" },
  { key: "operational", label: "Operational", desc: "halaman Pengiriman (nanti juga inventory)" },
  { key: "developer", label: "Developer", desc: "semua, termasuk log dan debug; hanya developer yang bisa memberi akses ini" },
];

export const TEAM_LABEL = Object.fromEntries(TEAMS.map((t) => [t.key, t.label])) as Record<Team, string>;

export type Access = { role: "admin" | "spv"; teams: Team[] };

export const isSuperuser = (u: Access) => u.role === "admin";
export const hasTeam = (u: Access, t: Team) => isSuperuser(u) || u.teams.includes(t);

/** Web Analisis Penjualan, baca + isi (= can_see_analisis() di DB). Sengaja TIDAK lewat hasTeam(): superuser tanpa tim tidak ikut. */
export const canSeeAnalisis = (u: Access) => u.teams.some((t) => ["developer", "sales", "boss", "management"].includes(t));

/** Halaman /operasional, baca + isi (= can_see_operasional() di DB). */
export const canSeeOperasional = (u: Access) => u.teams.some((t) => ["developer", "operational", "boss", "management"].includes(t));

/** Halaman pertama sesudah login. Ditentukan di sini, karena pengalihan berantai "/" -> Analisis -> Operational membuat halaman login macet. */
export const halamanAwal = (u: { teams: Team[] }) => (!canSeeAnalisis({ role: "spv", ...u }) && canSeeOperasional({ role: "spv", ...u }) ? "/operasional" : "/");

/** Akses AI (user 23 Des 2026): developer semua, Owner semua kecuali akun + log (menu developer), selain itu sesuai perannya.
 *  Management nanti: Sales + FAP saja. Akun demo selalu "biasa", juga saat memilih Owner: kalau tidak, harga modal ikut terbuka. */
export type AksesAi = "developer" | "owner" | "biasa";
export const aksesAi = (teams: Team[], demo: boolean): AksesAi =>
  teams.includes("developer") ? "developer" : teams.includes("boss") && !demo ? "owner" : "biasa";

/** Peran yang bisa dipilih sendiri oleh akun demo. Tidak boleh berisi developer. */
export const PERAN_DEMO = ["sales", "boss", "management"] as const satisfies readonly Team[];

/** Buat/ubah data project (client, alamat, jenis item, SPV, dll.). */
export const canEditProject = (u: Access) => hasTeam(u, "sales");
/** Update barang ready & tagihan secara batch. */
export const canBatchUpdate = (u: Access) => hasTeam(u, "fap") || hasTeam(u, "sales");
/** Pipeline sales (sekarang: tempel chat WA → data calon klien). */
export const canUsePipeline = (u: Access) => hasTeam(u, "sales");
/** Baca daftar & detail pipeline (superuser, sales, boss, atau fap — FAP dibatasi RLS ke Diproses). */
export const canReadPipeline = (u: Access) =>
  hasTeam(u, "sales") || hasTeam(u, "boss") || hasTeam(u, "fap");
/** Lihat halaman laporan pipeline (superuser, sales, atau boss; bukan FAP/SPV/Design). */
export const canSeeLaporan = (u: Access) => hasTeam(u, "sales") || hasTeam(u, "boss");
/** FAP tanpa hak baca semua (non-admin, non-sales, non-boss): hanya melihat baris Diproses dari RLS. */
export const isFapOnlyPipeline = (u: Access) =>
  hasTeam(u, "fap") && !hasTeam(u, "sales") && !hasTeam(u, "boss");
/** HUB SAJA (sedang mati): akun yang cuma punya tim "boss" tidak boleh input. User 23 Des 2026: Owner + Management nanti boleh
 *  baca + isi semua fitur. Saat Hub dihidupkan: ubah ini, is_read_only() di DB, dan policy tulis Hub untuk kedua tim. */
export const isReadOnly = (u: Access) =>
  !isSuperuser(u) && u.teams.length > 0 && u.teams.every((t) => t === "boss");
/** Buat survey lapangan (= `can_write_survey()` di DB): superuser, tim SPV, atau tim Sales; bukan akun read-only. */
export const canWriteSurvey = (u: Access) =>
  !isReadOnly(u) && (isSuperuser(u) || u.teams.includes("spv") || u.teams.includes("sales"));
/** Tandai survey dibaca, isi No. QUO, tautkan ke project, ubah/hapus survey siapa pun (= `sales_can_edit()`). */
export const canReviewSurvey = (u: Access) => hasTeam(u, "sales");
/** Beranda versi lapangan: SPV yang bukan sales/superuser. */
export const isFieldOnly = (u: Access) => !isSuperuser(u) && u.teams.includes("spv") && !u.teams.includes("sales");

/** Kelola master material, harga modal, harga jual, dan link klien (admin saja). */
export const canEditKatalog = (u: Access) => isSuperuser(u);
/** Tambah riwayat test print / pemakaian (superuser, design, atau sales; bukan akun read-only). */
export const canAddRiwayat = (u: Access) => !isReadOnly(u) && (hasTeam(u, "design") || hasTeam(u, "sales"));
/** Ubah/hapus satu baris riwayat: admin semua; design/sales hanya miliknya sendiri. */
export const canEditRiwayat = (u: Access & { id: string }, row: { created_by: string | null }) =>
  isSuperuser(u) || (canAddRiwayat(u) && row.created_by !== null && row.created_by === u.id);
/** Lihat harga modal / supplier (superuser atau boss). */
export const canSeeHargaModal = (u: Access) => hasTeam(u, "boss");
/** Lihat harga jual / preset kalkulator (superuser, sales, atau boss). */
export const canSeeHargaJual = (u: Access) => hasTeam(u, "sales") || hasTeam(u, "boss");

export const BILLING: { key: string; label: string }[] = [
  { key: "belum", label: "Belum ditagih" },
  { key: "invoice", label: "Invoice terkirim" },
  { key: "sebagian", label: "Dibayar sebagian" },
  { key: "lunas", label: "Lunas" },
];
export const BILLING_LABEL = Object.fromEntries(BILLING.map((b) => [b.key, b.label])) as Record<string, string>;
