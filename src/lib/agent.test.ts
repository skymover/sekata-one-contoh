import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AGENT_TOOL_NAMES,
  agentTokenStatus,
  allowedTools,
  canUseTool,
  defaultTokenExpiryDate,
  flattenText,
  formatLines,
  isValidIsoDate,
  parseBearerToken,
  parseDateRange,
  parseTokenExpiry,
  sanitizeArgs,
  truncateSummary,
} from "./agent/helpers.ts";
import type { Access } from "./roles.ts";

const u = (role: Access["role"], ...teams: Access["teams"]): Access => ({ role, teams });

describe("agent - allowedTools per peran", () => {
  it("admin mendapat semua 14 tool", () => {
    const list = allowedTools(u("admin"));
    assert.equal(list.length, 14);
    assert.deepEqual(list, [...AGENT_TOOL_NAMES]);
  });

  it("boss mendapat semua kecuali perlu_followup (13 tool, termasuk harga_modal, harga_jual, ringkasan_pipeline)", () => {
    const list = allowedTools(u("spv", "boss"));
    assert.ok(list.includes("harga_modal"));
    assert.ok(list.includes("harga_jual"));
    assert.ok(list.includes("cari_penawaran"));
    assert.ok(list.includes("ringkasan_pipeline"));
    assert.equal(list.includes("perlu_followup"), false);
    assert.equal(list.length, 13);
  });

  it("sales mendapat harga_jual, pipeline, perlu_followup; TIDAK mendapat harga_modal", () => {
    const list = allowedTools(u("spv", "sales"));
    assert.equal(list.includes("harga_modal"), false);
    assert.ok(list.includes("harga_jual"));
    assert.ok(list.includes("cari_penawaran"));
    assert.ok(list.includes("ringkasan_pipeline"));
    assert.ok(list.includes("perlu_followup"));
    assert.equal(list.length, 13);
  });

  it("fap mendapat cari_penawaran (RLS Diproses), TIDAK mendapat harga_modal, harga_jual, ringkasan_pipeline, perlu_followup", () => {
    const list = allowedTools(u("spv", "fap"));
    assert.ok(list.includes("cari_penawaran"));
    assert.equal(list.includes("harga_modal"), false);
    assert.equal(list.includes("harga_jual"), false);
    assert.equal(list.includes("ringkasan_pipeline"), false);
    assert.equal(list.includes("perlu_followup"), false);
    assert.equal(list.length, 10);
  });

  it("spv dan design hanya mendapat 9 tool umum", () => {
    for (const user of [u("spv", "spv"), u("spv", "design"), u("spv")]) {
      const list = allowedTools(user);
      assert.equal(list.length, 9);
      assert.equal(canUseTool(user, "harga_modal"), false);
      assert.equal(canUseTool(user, "harga_jual"), false);
      assert.equal(canUseTool(user, "cari_penawaran"), false);
      assert.equal(canUseTool(user, "ringkasan_pipeline"), false);
      assert.equal(canUseTool(user, "perlu_followup"), false);
      assert.ok(canUseTool(user, "cari_project"));
      assert.ok(canUseTool(user, "hitung_bidang"));
      assert.ok(canUseTool(user, "siapa_saya"));
    }
  });
});

describe("agent - sensor args & ringkasan", () => {
  it("memotong string > 200 karakter dan menyensor field token/secret/auth", () => {
    const longQ = "a".repeat(250);
    const out = sanitizeArgs({
      q: longQ,
      token: "rahasia-panjang-123",
      nested: {
        authorization: "Bearer abcdef",
        api_key: "key-123",
        safe: "ok",
      },
      arr: ["Bearer xyz987", "b".repeat(220)],
      n: 42,
      undef: undefined,
    });

    assert.equal((out.q as string).length, 200);
    assert.ok((out.q as string).endsWith("…"));
    assert.equal(out.token, "[REDACTED]");
    assert.deepEqual(out.nested, {
      authorization: "[REDACTED]",
      api_key: "[REDACTED]",
      safe: "ok",
    });
    assert.equal((out.arr as string[])[0], "[REDACTED]");
    assert.equal((out.arr as string[])[1].length, 200);
    assert.equal(out.n, 42);
    assert.equal("undef" in out, false);
  });

  it("truncateSummary meratakan baris baru dan memotong <= 200 karakter", () => {
    assert.equal(truncateSummary("12  baris\nbaru"), "12 baris baru");
    const long = "x".repeat(250);
    const res = truncateSummary(long);
    assert.equal(res.length, 200);
    assert.ok(res.endsWith("…"));
  });
});

describe("agent - format output <= 50 baris", () => {
  it("tidak memotong jika <= 50 baris", () => {
    const lines = Array.from({ length: 50 }, (_, i) => `baris ${i + 1}`);
    const out = formatLines(lines);
    assert.equal(out.split("\n").length, 50);
    assert.ok(!out.includes("dipotong"));
  });

  it("memotong > 50 baris dan tetap <= 50 baris dengan keterangan dipotong", () => {
    const lines = Array.from({ length: 80 }, (_, i) => `baris ${i + 1}`);
    const out = formatLines(lines, 50, { itemTotal: 79, itemShown: 48 });
    const split = out.split("\n");
    assert.equal(split.length, 50);
    assert.ok(split[49].includes("dipotong"));
    assert.ok(split[49].includes("48 dari 79"));
  });

  it("menghitung newline tersembunyi di dalam item agar total baris tetap <= 50", () => {
    const lines = Array.from({ length: 30 }, (_, i) => `baris ${i}\nsubbaris ${i}`);
    const out = formatLines(lines);
    assert.equal(out.split("\n").length, 50);
    assert.ok(out.endsWith("hasil lengkap)"));
  });

  it("flattenText membersihkan newline dan spasi ganda", () => {
    assert.equal(flattenText("  halo\r\n\ndunia   sekata "), "halo dunia sekata");
    assert.equal(flattenText(null), "");
  });
});

describe("agent - parse rentang tanggal", () => {
  it("menerima tanggal valid termasuk tahun kabisat", () => {
    assert.equal(isValidIsoDate("2024-02-29"), true);
    assert.equal(isValidIsoDate("2026-02-29"), false);
    assert.equal(isValidIsoDate("2026-11-31"), false);
    assert.deepEqual(parseDateRange("2026-11-01", "2026-11-30"), {
      dari: "2026-11-01",
      sampai: "2026-11-30",
    });
    assert.deepEqual(parseDateRange("2026-11-19", "2026-11-19"), {
      dari: "2026-11-19",
      sampai: "2026-11-19",
    });
  });

  it("menolak format salah, tanggal mustahil, atau dari > sampai", () => {
    assert.ok("error" in parseDateRange("19-11-2026", "2026-11-30"));
    assert.ok("error" in parseDateRange("2026-11-01", "2026-02-30"));
    assert.ok("error" in parseDateRange("2026-12-01", "2026-11-01"));
  });
});

describe("agent - bearer token & masa berlaku", () => {
  it("parseBearerToken valid & invalid", () => {
    const valid = "a".repeat(43);
    assert.equal(parseBearerToken(`Bearer ${valid}`), valid);
    assert.equal(parseBearerToken(`bearer   ${valid}  `), valid);
    assert.equal(parseBearerToken("Bearer pendek"), null);
    assert.equal(parseBearerToken("Basic abcdef"), null);
    assert.equal(parseBearerToken(null), null);
    assert.equal(parseBearerToken(`Bearer ${valid} extra`), null);
  });

  it("defaultTokenExpiryDate & parseTokenExpiry WIB", () => {
    const exp = defaultTokenExpiryDate(new Date("2026-11-19T00:00:00+07:00"), 90);
    assert.equal(exp, "2027-02-17");
    assert.deepEqual(parseTokenExpiry(""), { expiresAt: null });
    const parsed = parseTokenExpiry("2026-12-31");
    assert.ok("expiresAt" in parsed && parsed.expiresAt === "2026-12-31T16:59:59.000Z");
    assert.ok("error" in parseTokenExpiry("2026-02-30"));
  });

  it("agentTokenStatus membedakan aktif, kedaluwarsa, dan dicabut", () => {
    const now = new Date("2026-11-19T12:00:00Z").getTime();
    assert.equal(agentTokenStatus({ revoked_at: null, expires_at: null }, now), "aktif");
    assert.equal(
      agentTokenStatus({ revoked_at: null, expires_at: "2026-11-20T00:00:00Z" }, now),
      "aktif",
    );
    assert.equal(
      agentTokenStatus({ revoked_at: null, expires_at: "2026-11-19T00:00:00Z" }, now),
      "kedaluwarsa",
    );
    assert.equal(
      agentTokenStatus(
        { revoked_at: "2026-11-18T00:00:00Z", expires_at: "2026-11-20T00:00:00Z" },
        now,
      ),
      "dicabut",
    );
  });
});
