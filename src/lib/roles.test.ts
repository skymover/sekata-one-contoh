import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canAddRiwayat,
  canBatchUpdate,
  canEditKatalog,
  canEditProject,
  canEditRiwayat,
  canReadPipeline,
  canReviewSurvey,
  canSeeAnalisis,
  PERAN_DEMO,
  aksesAi,
  canSeeHargaJual,
  canSeeHargaModal,
  canSeeLaporan,
  canUsePipeline,
  canWriteSurvey,
  hasTeam,
  isFapOnlyPipeline,
  isFieldOnly,
  isReadOnly,
  TEAMS,
  type Access,
} from "./roles.ts";

const u = (role: Access["role"], ...teams: Access["teams"]): Access => ({ role, teams });

test("tim boss ada di TEAMS (toggle /admin/users)", () => {
  assert.ok(TEAMS.some((t) => t.key === "boss"));
});

test("Analisis: developer, sales, boss, management; superuser tanpa tim dan tim lapangan ditolak", () => {
  for (const t of ["developer", "sales", "boss", "management"] as const) assert.equal(canSeeAnalisis(u("spv", t)), true, t);
  assert.equal(canSeeAnalisis(u("admin")), false);
  assert.equal(canSeeAnalisis(u("spv", "spv", "design", "fap")), false);
});

test("akun boss saja = read-only, tanpa hak input apa pun", () => {
  const boss = u("spv", "boss");
  assert.equal(isReadOnly(boss), true);
  assert.equal(canEditProject(boss), false);
  assert.equal(canBatchUpdate(boss), false);
  assert.equal(canUsePipeline(boss), false);
  assert.equal(isFieldOnly(boss), false); // beranda lengkap, bukan versi lapangan
});

test("boss + tim lain / admin / tanpa tim tidak read-only", () => {
  assert.equal(isReadOnly(u("spv", "boss", "sales")), false); // digabung = ikut hak tulis sales
  assert.equal(isReadOnly(u("admin", "boss")), false);
  assert.equal(isReadOnly(u("spv", "spv")), false);
  assert.equal(isReadOnly(u("spv")), false);
  assert.equal(hasTeam(u("admin"), "boss"), true); // superuser = semua tim
});

test("survey: tulis = superuser/SPV/sales, review = superuser/sales, boss tidak", () => {
  const cases: [Access, boolean, boolean][] = [
    [u("admin"), true, true],
    [u("spv", "spv"), true, false],
    [u("spv", "sales"), true, true],
    [u("spv", "spv", "sales"), true, true],
    [u("spv", "design"), false, false],
    [u("spv", "fap"), false, false],
    [u("spv"), false, false],
    [u("spv", "boss"), false, false],
    [u("spv", "boss", "spv"), true, false],
    [u("spv", "boss", "sales"), true, true],
  ];
  for (const [user, write, review] of cases) {
    assert.equal(canWriteSurvey(user), write, `canWriteSurvey ${JSON.stringify(user)}`);
    assert.equal(canReviewSurvey(user), review, `canReviewSurvey ${JSON.stringify(user)}`);
  }
});

test("katalog: edit = admin, riwayat = admin/design/sales, harga modal = admin/boss, harga jual = admin/sales/boss", () => {
  const cases: [Access, boolean, boolean, boolean, boolean][] = [
    [u("admin"), true, true, true, true],
    [u("spv", "boss"), false, false, true, true],
    [u("spv", "sales"), false, true, false, true],
    [u("spv", "design"), false, true, false, false],
    [u("spv", "spv"), false, false, false, false],
    [u("spv", "fap"), false, false, false, false],
    [u("spv"), false, false, false, false],
    [u("spv", "boss", "sales"), false, true, true, true],
    [u("spv", "boss", "design"), false, true, true, true],
  ];
  for (const [user, editKat, addRiw, modal, jual] of cases) {
    assert.equal(canEditKatalog(user), editKat, `canEditKatalog ${JSON.stringify(user)}`);
    assert.equal(canAddRiwayat(user), addRiw, `canAddRiwayat ${JSON.stringify(user)}`);
    assert.equal(canSeeHargaModal(user), modal, `canSeeHargaModal ${JSON.stringify(user)}`);
    assert.equal(canSeeHargaJual(user), jual, `canSeeHargaJual ${JSON.stringify(user)}`);
  }
});

test("canEditRiwayat: admin semua (termasuk legacy null), design/sales hanya created_by sendiri", () => {
  assert.equal(canEditRiwayat({ id: "a1", ...u("admin") }, { created_by: null }), true);
  assert.equal(canEditRiwayat({ id: "a1", ...u("admin") }, { created_by: "u2" }), true);
  assert.equal(canEditRiwayat({ id: "u1", ...u("spv", "design") }, { created_by: "u1" }), true);
  assert.equal(canEditRiwayat({ id: "u1", ...u("spv", "design") }, { created_by: "u2" }), false);
  assert.equal(canEditRiwayat({ id: "u1", ...u("spv", "design") }, { created_by: null }), false);
  assert.equal(canEditRiwayat({ id: "u1", ...u("spv", "sales") }, { created_by: "u1" }), true);
  assert.equal(canEditRiwayat({ id: "u1", ...u("spv", "spv") }, { created_by: "u1" }), false);
  assert.equal(canEditRiwayat({ id: "u1", ...u("spv", "boss") }, { created_by: "u1" }), false);
});

test("pipeline & laporan: read = admin/sales/boss/fap, laporan = admin/sales/boss, tempel = admin/sales", () => {
  // [user, canReadPipeline, canSeeLaporan, canUsePipeline, isFapOnlyPipeline]
  const cases: [Access, boolean, boolean, boolean, boolean][] = [
    [u("admin"), true, true, true, false],
    [u("spv", "sales"), true, true, true, false],
    [u("spv", "boss"), true, true, false, false],
    [u("spv", "fap"), true, false, false, true],
    [u("spv", "spv"), false, false, false, false],
    [u("spv", "design"), false, false, false, false],
    [u("spv"), false, false, false, false],
    [u("spv", "boss", "fap"), true, true, false, false],
    [u("spv", "sales", "fap"), true, true, true, false],
    [u("admin", "fap"), true, true, true, false],
  ];
  for (const [user, readP, lap, useP, fapOnly] of cases) {
    assert.equal(canReadPipeline(user), readP, `canReadPipeline ${JSON.stringify(user)}`);
    assert.equal(canSeeLaporan(user), lap, `canSeeLaporan ${JSON.stringify(user)}`);
    assert.equal(canUsePipeline(user), useP, `canUsePipeline ${JSON.stringify(user)}`);
    assert.equal(isFapOnlyPipeline(user), fapOnly, `isFapOnlyPipeline ${JSON.stringify(user)}`);
  }
});

test("akun demo tidak bisa memilih developer, dan semua pilihannya bisa membuka Analisis", () => {
  assert.equal((PERAN_DEMO as readonly string[]).includes("developer"), false);
  for (const t of PERAN_DEMO) assert.equal(canSeeAnalisis({ role: "spv", teams: [t] }), true, t);
});

test("akses AI: developer dan Owner penuh, akun demo tidak pernah", () => {
  assert.equal(aksesAi(["sales", "developer"], false), "developer");
  assert.equal(aksesAi(["boss"], false), "owner");
  for (const t of ["sales", "management", "fap"] as const) assert.equal(aksesAi([t], false), "biasa", t);
  assert.equal(aksesAi(["boss"], true), "biasa");
});
