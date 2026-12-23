import assert from "node:assert/strict";
import { test } from "node:test";
import { barisCetak, hitungBaris, hitungQty, jumlahkan, naik2, nomorSesudah, pasangkan } from "./ai/dokumen-hitung.ts";

const barang = new Map([["4100.99.001", { nama: "CSD Wallpaper On Vinyl", satuan: ["m²"] }], ["100001", { nama: "Installation", satuan: ["m²"] }], ["4100.01.002", { nama: "Sincol", satuan: ["m'", "Roll"] }], ["100016", { nama: "Material Test Print", satuan: ["m²"] }]]);
test("qty dibulatkan ke atas 2 desimal", () => { assert.equal(naik2(3.135), 3.14); assert.equal(naik2(3.14), 3.14); assert.equal(naik2(1.1 * 2.45 * 8), 21.56); });
test("hitungan penawaran", () => {
  const w = { item_no: "4100.99.001", price: 800_000, discount_percent: 15 };
  const b = hitungBaris([{ ...w, panels: [{ width_cm: 110, height_cm: 245, count: 8 }] }, { ...w, panels: [{ width_cm: 382.5, height_cm: 245, count: 1 }] }, { ...w, panels: [{ width_cm: 80, height_cm: 245, count: 2 }] }, { item_no: "100001", price: 100_000, sum_of_lines: [1, 2, 3] }], barang);
  assert.deepEqual(b.map((x) => x.qty), [21.56, 9.38, 3.92, 34.86]);
  assert.deepEqual(b.map((x) => x.total), [14_660_800, 6_378_400, 2_665_600, 3_486_000]);
  assert.deepEqual(jumlahkan(b), { subtotal: 27_190_800, ppn: 2_990_988, total: 30_181_788 });
});
test("baris yang salah ditolak", () => {
  assert.throws(() => hitungBaris([{ item_no: "xx", price: 1, qty: 1 }], barang), /does not exist/);
  assert.throws(() => hitungBaris([{ item_no: "4100.99.001", price: 1 }], barang), /exactly one/);
  assert.throws(() => hitungBaris([{ item_no: "4100.01.002", price: 1, panels: [{ width_cm: 1, height_cm: 1, count: 1 }] }], barang), /sold per/);
  assert.throws(() => hitungBaris([{ item_no: "100001", price: 1, sum_of_lines: [1] }], barang), /earlier lines/);
});
test("nomor berikutnya", () => {
  assert.equal(nomorSesudah("QUO", "KMP-RY", "2026-12-23", ["QUO/KMP-RY/2612-005", "QUO/KMP-RY/2601-001", "QUO/KMP-RY/2512-190", "QUO/KMP-RYX/2612-999"]), "QUO/KMP-RY/2612-006");
  assert.equal(nomorSesudah("QUO", "SKT-ES", "2027-01-06", ["QUO/SKT-ES/2612-055"]), "QUO/SKT-ES/2701-001");
});
test("RO: satuan lain, test print, dan revisi", () => {
  assert.deepEqual(hitungQty([{ item_no: "4100.01.002", unit: "roll", qty: 25 }, { item_no: "100016", panels: [{ width_cm: 42, height_cm: 29.7, count: 2 }] }], barang).map((x) => [x.qty, x.unit]), [[25, "Roll"], [0.25, "m²"]]);
  assert.throws(() => hitungQty([{ item_no: "4100.99.001", unit: "Roll", qty: 1 }], barang), /sold per m²/);
  assert.equal(nomorSesudah("RO", "KMP-ES", "2026-12-23", ["RO/KMP-ES/2612-002", "QUO/KMP-ES/2612-900"]), "RO/KMP-ES/2612-003");
  assert.deepEqual(pasangkan([2, 0], [11, 12, 13]), { pakai: [12, 0], hapus: [11, 13] });
  assert.throws(() => pasangkan([1, 1], [11]), /twice/); assert.throws(() => pasangkan([4], [11]), /does not exist/);
});
test("catatan yang tidak akan tercetak", () => { assert.equal(barisCetak("Material : Rustic\nSize : L 1,10 x T 2,45 m x8 pcs"), 2); assert.equal(barisCetak("a\nb\nc\nd"), 4); assert.equal(barisCetak("x".repeat(90)), 3); });
