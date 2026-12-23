import assert from "node:assert/strict";
import { test } from "node:test";
import { clip, eventAvailable, idleDays, wantsEvent, type PushEvent } from "./push-events.ts";
import type { Access } from "./roles.ts";

const u = (role: Access["role"], ...teams: Access["teams"]): Access => ({ role, teams });
const admin = u("admin");
const sales = u("spv", "sales");
const spv = u("spv", "spv");
const design = u("spv", "design");
const boss = u("spv", "boss");

test("survey baru: superuser, sales, bos — bukan SPV/design", () => {
  assert.deepEqual([admin, sales, boss, spv, design].map((x) => eventAvailable(x, "survey_baru")), [true, true, true, false, false]);
});

test("flag: semua yang bisa mengisi, bukan akun Bos", () => {
  assert.equal(eventAvailable(spv, "flag"), true);
  assert.equal(eventAvailable(boss, "flag"), false);
});

test("project diam: superuser, sales, bos", () => {
  assert.deepEqual([admin, sales, boss, spv, design].map((x) => eventAvailable(x, "project_idle")), [true, true, true, false, false]);
});

test("default update project: on untuk superuser/sales/bos, off untuk SPV/design; pilihan orang menang", () => {
  const e: PushEvent = "update_status";
  assert.deepEqual([admin, sales, boss, spv, design].map((x) => wantsEvent(x, null, e)), [true, true, true, false, false]);
  assert.equal(wantsEvent(spv, { update_status: true }, e), true);
  assert.equal(wantsEvent(admin, { update_status: false }, e), false);
  assert.equal(wantsEvent(admin, { update_status: null }, e), true);
});

test("pilihan tidak bisa membuka event yang tidak relevan", () => {
  assert.equal(wantsEvent(spv, { survey_baru: true }, "survey_baru"), false);
  assert.equal(wantsEvent(boss, { flag: true }, "flag"), false);
});

test("idleDays & clip", () => {
  const day = 86_400_000;
  assert.equal(idleDays(0, 5 * day - 1), 4);
  assert.equal(idleDays(0, 5 * day), 5);
  assert.equal(clip("  a\n b  "), "a b");
  assert.equal(clip("x".repeat(10), 5), "xxxx…");
  assert.equal(clip(null), "");
});
