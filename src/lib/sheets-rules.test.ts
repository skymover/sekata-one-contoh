import test from "node:test";
import assert from "node:assert/strict";
import { CRM, DATA, V2, bolehBaca, bolehTulis, catatanTulis, kotak, tampil } from "./sheets-rules.ts";
import { IDLE_MENIT, SIMPAN_JAM, sesiAktif, sesiCookie } from "./sesi.ts";

test("baca: hanya tab yang terdaftar", () => {
  assert.ok(bolehBaca(CRM, "CRM!A2:Y1000") && bolehBaca(DATA, "Data!A2:L2") && bolehBaca(V2, "Lists!K2:K500"));
  for (const [s, r] of [[CRM, "Rahasia!A1:B2"], ["lain", "CRM!A1"], [CRM, "CRM!A:Z"], [DATA, "CRM!A1"], [CRM, "CRM!A1/../x"]]) assert.ok(!bolehBaca(s, r), r);
});
test("tulis: hanya sel yang dipakai halaman", () => {
  assert.ok(bolehTulis(CRM, "CRM!X120", [[46378]]) && bolehTulis(CRM, "CRM!C3", [[true]]) && bolehTulis(DATA, "Kontrol!B1:B3", [["a"], ["minta"], ["c"]]));
  assert.ok(bolehTulis(DATA, "Jawaban!A12:G12", [["", "", "", "", "", "", ""]]));
  for (const [s, r, v] of [[CRM, "CRM!X2", [[1]]], [CRM, "CRM!S9", [["x"]]], [CRM, "CRM!T9", [[1]]], [CRM, "CRM!C3:C9", [[true]]], [CRM, "CRM!C3", [[true, true]]], [CRM, "CRM!C3", [[null]]], [DATA, "Jawaban!A12:G13", [["", "", "", "", "", "", ""]]], [DATA, "Data!A2", [["x"]]], [V2, "Lists!E2", [["x"]]]] as [string, string, unknown][]) assert.ok(!bolehTulis(s, r, v), r);
});
test("catatan log pendek", () => {
  assert.equal(catatanTulis("CRM!X9", [[46378]], "QUO/A"), "QUO/A: Last Follow Up = hari ini");
  assert.equal(catatanTulis("CRM!C9", [[true]], "QUO/A"), "QUO/A: Closed = true");
});
test("sesi habis sesudah batas", () => {
  const t = 1_797_900_000_000;
  assert.deepEqual(sesiAktif(`${t}.7`, t + IDLE_MENIT * 60_000), { logId: 7, simpan: false });
  for (const v of [`${t - IDLE_MENIT * 60_000 - 1}.7`, undefined, "x", `${t + 3_600_000}.7`]) assert.equal(sesiAktif(v, t), null);
});
test("tetap masuk: batas jam, diperpanjang selama dipakai", () => {
  const t = 1_797_900_000_000, j = 3_600_000, c = sesiCookie(7, t, true);
  assert.equal(c.options.maxAge, SIMPAN_JAM * 3600);
  assert.equal(sesiCookie(7, t).options.maxAge, undefined);
  assert.deepEqual(sesiAktif(c.value, t + SIMPAN_JAM * j), { logId: 7, simpan: true });
  assert.equal(sesiAktif(c.value, t + SIMPAN_JAM * j + 1), null);
  assert.ok(sesiAktif(sesiCookie(7, t + 7 * j, true).value, t + 14 * j));
});
test("range jadi kotak baris/kolom", () => {
  assert.deepEqual(kotak("CRM!A2:Y1000"), { tab: "CRM", r1: 2, k1: 1, r2: 1000, k2: 25 });
  assert.deepEqual(kotak("CRM!S9"), { tab: "CRM", r1: 9, k1: 19, r2: 9, k2: 19 });
});
test("teks sama seperti tampilan sheet", () => {
  assert.deepEqual(tampil("CRM!X9", [[46378]]), [["22 Des 26"]]);
  assert.deepEqual(tampil("CRM!C9", [[true]]), [["TRUE"]]);
  assert.deepEqual(tampil("CRM!V9", [[2]]), [["2"]]);
});
