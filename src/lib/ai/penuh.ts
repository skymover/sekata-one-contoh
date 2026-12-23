import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { type AksesAi, TEAM_LABEL, type Team } from "@/lib/roles";
import type { Baris, Tabel } from "./tabel";

// Lihat aksesAi() di roles.ts: semua peran mendapat data Analisis, Owner + developer ditambah isi Hub dan harga modal, developer juga akun + log pemakaian.
// Saat fitur baru dibuka untuk peran lain, tambahkan tabelnya untuk peran itu di sini.

const wib = (x: string | null) => (x ? new Date(new Date(x).getTime() + 7 * 3_600_000).toISOString().slice(0, 16).replace("T", " ") : null);
/** Catatan project berisi nomor HP klien; itu tidak dikirim ke layanan AI. */
export const tanpaTelepon = (s: string | null) => s?.replace(/(?:\+\s?\d{1,3}|\b62(?=[\s-]?8)|\b0(?=[28]))[\d\s().-]{6,17}\d/g, "[phone hidden]") ?? null;

export async function tabelTambahan(supabase: SupabaseClient, akses: AksesAi): Promise<Tabel> {
  if (akses === "biasa") return {};
  const admin = createAdminClient(), sejak = new Date(Date.now() - 90 * 86_400_000).toISOString();
  // Hanya developer dan Owner yang sampai ke sini, jadi harga boleh dibaca lewat admin; akun + log dibuang untuk Owner di bawah.
  const hasil = await Promise.all([
    supabase.from("projects").select("id, name, client_name, city, address, status, progress, stage, eta, install_date, quo_no, ro_no, billing, item_types, design_tags, notes, created_at").limit(2000),
    supabase.from("status_updates").select("project_id, stage, status, note, created_by, created_at").order("created_at", { ascending: false }).limit(3000),
    supabase.from("photos").select("project_id").limit(10_000),
    supabase.from("materials").select("id, kode, nama, jenis, finish, lebar, cocok, catatan, aktif"),
    admin.from("material_prices").select("material_id, label, nilai_teks, nilai, satuan, sumber, updated_at"),
    admin.from("sell_prices").select("material_id, label, harga, satuan, diskon_persen, min_charge, aktif"),
    supabase.from("material_history").select("material_id, tipe, tanggal, ro_no, proyek, varian, ukuran, hasil, catatan").limit(3000),
    admin.from("profiles").select("id, full_name, role, teams, must_set_password"),
    admin.from("audit_log").select("user_id, jenis, catatan, created_at, last_seen_at, logout_at").gte("created_at", sejak).order("id", { ascending: false }).limit(3000),
    admin.from("ai_log").select("user_id, tanya, blokir, model, token_masuk, token_cache, token_keluar, ms, dibuat").gte("dibuat", sejak).order("id", { ascending: false }).limit(3000),
  ]);
  const salah = hasil.find((x) => x.error)?.error;
  if (salah) throw new Error(salah.message);
  const [projects, updates, photos, materials, modal, jual, uji, users, audit, ai] = hasil.map((x) => (x.data ?? []) as Baris[]);
  const peta = (b: Baris[], k: string) => new Map(b.map((x) => [x.id, x[k] as string]));
  const proyek = peta(projects, "name"), orang = peta(users, "full_name"), bahan = peta(materials, "nama");
  const foto = new Map<unknown, number>(), terakhir = new Map<unknown, string>();
  for (const p of photos) foto.set(p.project_id, (foto.get(p.project_id) ?? 0) + 1);
  for (const u of updates) if (!terakhir.has(u.project_id)) terakhir.set(u.project_id, u.created_at as string);
  const t = (x: unknown) => wib(x as string | null);
  const isi: Tabel = {
    proyek: projects.filter((p) => !String(p.name).startsWith("(Nama proyek")).map(({ id, name, client_name, city, address, notes, created_at, ...p }) => ({
      nama: name, klien: client_name, kota: city, alamat: address, ...p, catatan: tanpaTelepon(notes as string | null), jumlah_foto: foto.get(id) ?? 0, update_terakhir: t(terakhir.get(id) ?? null), dibuat: t(created_at),
    })),
    riwayat_proyek: updates.filter((u) => proyek.has(u.project_id)).map((u) => ({ proyek: proyek.get(u.project_id), waktu: t(u.created_at), stage: u.stage, status: u.status, catatan: tanpaTelepon(u.note as string | null), oleh: orang.get(u.created_by) })),
    material: materials.map(({ kode, nama, jenis, finish, lebar, cocok, catatan, aktif }) => ({ kode, nama, jenis, finish, lebar, cocok, catatan, aktif })),
    harga_modal: modal.map((x) => ({ material: bahan.get(x.material_id), label: x.label, nilai: x.nilai, nilai_teks: x.nilai_teks, satuan: x.satuan, sumber: x.sumber, diperbarui: t(x.updated_at) })),
    harga_jual: jual.map(({ material_id, ...x }) => ({ material: bahan.get(material_id), ...x })),
    riwayat_material: uji.map(({ material_id, ...x }) => ({ material: bahan.get(material_id), ...x })),
  };
  if (akses !== "developer") return isi;
  return {
    ...isi,
    pengguna: users.map((u) => ({ nama: u.full_name, peran: u.role === "admin" ? "Superuser" : (u.teams as Team[]).map((k) => TEAM_LABEL[k]).join(", "), sudah_ganti_password: !u.must_set_password })),
    aktivitas: audit.map((x) => ({ waktu: t(x.created_at), nama: orang.get(x.user_id), jenis: x.jenis, catatan: x.catatan, terakhir_aktif: t(x.last_seen_at), logout: t(x.logout_at) })),
    pemakaian_ai: ai.map((x) => ({ waktu: t(x.dibuat), nama: orang.get(x.user_id), tanya: x.tanya, blokir: x.blokir, model: x.model, token_masuk: x.token_masuk, token_cache: x.token_cache, token_keluar: x.token_keluar, ms: x.ms })),
  };
}

const ARTI_HUB = `
- proyek = field projects (installation) with stage and progress in percent; riwayat_proyek = their updates over time. Say when a project was last updated if that is more than two weeks ago, because the field data may be old. Phone numbers are hidden from you.
- material, harga_modal (cost price from suppliers), harga_jual (selling price presets), riwayat_material (test prints and usage) = the material catalog. Prices are a manual list, not live from Accurate.`;
const ARTI_LOG = `
- pengguna = accounts of Sekata One. aktivitas = logins (jenis 'sesi': waktu = login time) and data changes. pemakaian_ai = questions asked to you by everyone in the last 90 days. Times are WIB.`;
export const ARTI: Record<AksesAi, string> = { biasa: "", owner: ARTI_HUB, developer: ARTI_HUB + ARTI_LOG };
/** Bahan pertanyaan tambahan yang boleh diloloskan satpam. */
export const TOPIK: Record<AksesAi, string> = {
  biasa: "",
  owner: ", field projects and their progress, the material catalog with cost and selling prices",
  developer: ", field projects and their progress, the material catalog with cost and selling prices, and the use of the web itself (accounts, who logged in, activity log, AI usage)",
};
