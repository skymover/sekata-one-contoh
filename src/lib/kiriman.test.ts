import assert from "node:assert/strict";
import { test } from "node:test";
import { type Kiriman, cocok, kirimanSchema, terlambat } from "./kiriman.ts";

const isi = { tanggal: "2026-12-23", barang: [{ nama: "Katalog Sincol", jumlah: 1 }], penerima: "Ibu Kirana", alamat: "", diminta_oleh: "", cara_kirim: "", no_resi: "", keputusan: "dipinjam" as const, rencana_kembali: "2027-01-06", kembali: null, catatan: "" };
test("kiriman: tanggal kembali hanya untuk yang dipinjam", () => {
  assert.equal(kirimanSchema.parse(isi).rencana_kembali, "2027-01-06");
  assert.equal(kirimanSchema.parse({ ...isi, keputusan: "diberikan" }).rencana_kembali, null);
  assert.equal(kirimanSchema.safeParse({ ...isi, kembali: "2026-12-01" }).success, false);
  assert.equal(kirimanSchema.safeParse({ ...isi, barang: [] }).success, false);
  assert.equal(kirimanSchema.safeParse({ ...isi, penerima: " " }).success, false);
});
test("kiriman: terlambat dan saringan", () => {
  const k = { ...isi, id: "x" } as Kiriman;
  assert.equal(terlambat(k, "2027-01-06"), false); assert.equal(terlambat(k, "2027-01-07"), true); assert.equal(terlambat({ ...k, kembali: "2027-01-05" }, "2027-01-07"), false);
  assert.equal(cocok({ ...k, kembali: "2027-01-05" }, "dipinjam", "2027-01-07"), false); assert.equal(cocok({ ...k, keputusan: "belum" }, "belum", "2027-01-07"), true);
});
