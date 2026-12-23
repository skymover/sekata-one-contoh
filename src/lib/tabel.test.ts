import assert from "node:assert/strict";
import { test } from "node:test";
import { type Dataset, susunTabel, tglIso } from "./ai/tabel.ts";

const dasar = { tgl: "2026-12-01", tahun: 2026, bulan: 12, klien: "A", deskripsi: "x", kategori: "Wallpaper" };
const data: Dataset = {
  so: [{ ...dasar, no: "QUO/KMP-RY/2612-001", company: "KMP", sales: "Raka", consultant: "(tanpa consultant)", nilai: 100 }, { ...dasar, no: "QUO/KMP-RY/2612-002", company: "KMP", sales: "Raka", consultant: "Studio B", nilai: 50 }],
  quo: [{ ...dasar, no: "QUO/KMP-RY/2612-001", status: "Jadi SO", consultant: "(tanpa consultant)", nilai: 100, baris: [] }, { ...dasar, no: "QUO/KMP-RY/2612-003", status: "Terbuka", consultant: null, nilai: 30, baris: [{ item: "SC424", qty: 3, nilai_bersih: 30 }] }],
  so_lines: [{ no: "QUO/KMP-RY/2612-001", tgl: "2026-12-01", tahun: 2026, item: "Rustic", produk: "Sincol", qty: 5, nilai_bersih: 100 }],
  ro: [], drafts: [],
  luar_accurate: [{ no: "QUO/MP-ES/2612-004", tgl: "2026-12-02", tahun: 2026, klien: "B", sumber: "MP", status: "Terbuka", nilai: 20, kategori: "Panel", baris: [["Panel X", "Panel", 2, "m2", 10, 0, 20]] }],
};

test("teks '(tanpa consultant)' bukan nama consultant", () => {
  const t = susunTabel(data, [], [], []);
  assert.deepEqual(t.penjualan.map((r) => r.consultant), [null, "Studio B"]);
  assert.equal(t.penawaran.find((r) => r.no === "QUO/KMP-RY/2612-001")?.consultant, null);
});
test("baris penawaran lengkap: yang jadi SO dan MP/SKL ikut", () => {
  const b = susunTabel(data, [], [], []).baris_penawaran;
  assert.deepEqual(b.map((r) => [r.no, r.item, r.produk, r.qty, r.nilai_bersih]), [
    ["QUO/KMP-RY/2612-001", "Rustic", "Sincol", 5, 100], ["QUO/KMP-RY/2612-003", "SC424", "SC424", 3, 30], ["QUO/MP-ES/2612-004", "Panel X", "Panel X", 2, 20],
  ]);
});
test("tanggal follow-up: tulisan Indonesia, Inggris, dan ISO", () => {
  assert.deepEqual(["21 Des 26", "21 Dec 26", "2026-12-21", "besok"].map(tglIso), ["2026-12-21", "2026-12-21", "2026-12-21", null]);
});
