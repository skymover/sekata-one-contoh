import assert from "node:assert/strict";
import { test } from "node:test";
import { Sementara, ulangi, urutanModel } from "./ai/ulangi.ts";

const diam = (s: AbortSignal) => new Promise<never>((_, x) => s.addEventListener("abort", () => x(new DOMException("putus", "AbortError"))));
const bebas = new AbortController().signal;
test("ulangi: panggilan yang diam diputus lalu dicoba lagi", async () => {
  let n = 0;
  assert.equal(await ulangi((s) => (++n < 3 ? diam(s) : Promise.resolve("ya")), bebas, [20, 20, 20]), "ya");
  assert.equal(n, 3);
  await assert.rejects(ulangi(diam, bebas, [10, 10]), Sementara);
});
test("ulangi: selama ada kabar tidak diputus", async () => {
  let n = 0;
  await ulangi(async (_, hidup) => { n++; for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 30)); hidup(); } }, bebas, [120, 120]);
  assert.equal(n, 1);
});
test("ulangi: galat biasa dan pembatalan user tidak diulang", async () => {
  let n = 0;
  await assert.rejects(ulangi(async () => { n++; throw new Error("saldo habis"); }, bebas, [50, 50]), /saldo/);
  const c = new AbortController(); setTimeout(() => c.abort(), 10);
  await assert.rejects(ulangi((s) => { n++; return diam(s); }, c.signal, [500, 500]));
  assert.equal(n, 2);
});
test("ulangi: model yang macet pindah ke belakang, lalu kembali", async () => {
  const libur = new Map([["a", 100]]);
  assert.deepEqual(urutanModel(["a", "b", "c"], libur, 50), ["b", "c", "a"]);
  assert.deepEqual(urutanModel(["a", "b", "c"], libur, 101), ["a", "b", "c"]);
  const gagal: number[] = [];
  assert.equal(await ulangi(async (_, __, i) => { if (i < 2) throw new Sementara("router 402", "kredit habis"); return i; }, bebas, [50, 50, 50], (i) => gagal.push(i)), 2);
  assert.deepEqual(gagal, [0, 1]);
  await assert.rejects(ulangi(async () => { throw new Sementara("router 402", "kredit habis"); }, bebas, [50, 50]), /kredit habis/);
});
