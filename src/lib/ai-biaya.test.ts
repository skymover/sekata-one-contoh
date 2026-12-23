import assert from "node:assert/strict";
import { test } from "node:test";
import { KURS, PENYEDIA, biaya, sebulan } from "./ai-biaya.ts";

test("biaya AI: cache dan jam sibuk dihitung terpisah", () => {
  const [ds] = PENYEDIA, satu = { masuk: 1_000_000, cache: 400_000, keluar: 100_000 };
  assert.ok(Math.abs(biaya(ds, [{ ...satu, sibuk: true }]) - (0.6 * 0.3 + 0.4 * 0.006 + 0.1 * 1.2) * KURS) < 0.01);
  assert.ok(Math.abs(biaya(ds, [{ ...satu, sibuk: true }]) - 2 * biaya(ds, [{ ...satu, sibuk: false }])) < 0.01);
});
test("biaya AI: perkiraan sebulan baru muncul sesudah 7 hari", () => {
  const awal = "2027-01-01T00:00:00Z", hari = (n: number) => Date.parse(awal) + n * 86_400_000;
  assert.equal(sebulan(100, awal, hari(3)), null);
  assert.equal(sebulan(100, awal, hari(10)), 300);
});
