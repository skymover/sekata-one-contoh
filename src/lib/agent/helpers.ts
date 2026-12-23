// Helper murni modul Asisten Sekata AI (MCP): otorisasi tool per peran, sensor audit arg,
// validasi rentang tanggal, pemformatan output <= 50 baris, dan validasi token Bearer.
// Tanpa dependensi server-only / Supabase agar bisa dites langsung dengan node:test.

import {
  canReadPipeline,
  canSeeHargaJual,
  canSeeHargaModal,
  canSeeLaporan,
  canUsePipeline,
  type Access,
} from "../roles.ts";

export const AGENT_TOOL_NAMES = [
  "cari_project",
  "detail_project",
  "jadwal_pasang",
  "list_survey",
  "detail_survey",
  "hitung_bidang",
  "cari_material",
  "riwayat_material",
  "harga_modal",
  "harga_jual",
  "cari_penawaran",
  "ringkasan_pipeline",
  "perlu_followup",
  "siapa_saya",
] as const;

export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];

/** Cek apakah akses user mengizinkan pemanggilan satu tool MCP. */
export function canUseTool(access: Access, tool: AgentToolName): boolean {
  switch (tool) {
    case "harga_modal":
      return canSeeHargaModal(access);
    case "harga_jual":
      return canSeeHargaJual(access);
    case "cari_penawaran":
      return canReadPipeline(access);
    case "ringkasan_pipeline":
      return canSeeLaporan(access);
    case "perlu_followup":
      return canUsePipeline(access);
    case "cari_project":
    case "detail_project":
    case "jadwal_pasang":
    case "list_survey":
    case "detail_survey":
    case "hitung_bidang":
    case "cari_material":
    case "riwayat_material":
    case "siapa_saya":
      return true;
  }
}

/** Daftar tool MCP yang diizinkan untuk akses user ini (dipakai sebelum registrasi ke McpServer). */
export function allowedTools(access: Access): AgentToolName[] {
  return AGENT_TOOL_NAMES.filter((name) => canUseTool(access, name));
}

// ---------------------------------------------------------------------------
// Sensor argumen & ringkasan untuk agent_audit_log
// ---------------------------------------------------------------------------

const SENSITIVE_KEY_RE = /token|secret|password|authorization|bearer|cookie|api_?key/i;
const BEARER_VALUE_RE = /^\s*bearer\s+\S+/i;
const MAX_AUDIT_DEPTH = 6;
const MAX_AUDIT_ARRAY = 100;

export function truncateString(value: string, maxLen = 200): string {
  if (maxLen <= 0) return "";
  if (value.length <= maxLen) return value;
  if (maxLen === 1) return "…";
  return `${value.slice(0, maxLen - 1)}…`;
}

function sanitizeValue(value: unknown, maxLen: number, depth: number): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    if (BEARER_VALUE_RE.test(value)) return "[REDACTED]";
    return truncateString(value, maxLen);
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= MAX_AUDIT_DEPTH) return "[TRUNCATED]";

  if (Array.isArray(value)) {
    const sliced = value.slice(0, MAX_AUDIT_ARRAY).map((item) => sanitizeValue(item, maxLen, depth + 1));
    if (value.length > MAX_AUDIT_ARRAY) {
      sliced.push(`… (+${value.length - MAX_AUDIT_ARRAY} item)`);
    }
    return sliced;
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val === undefined) continue;
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitizeValue(val, maxLen, depth + 1);
      }
    }
    return out;
  }

  return truncateString(String(value), maxLen);
}

/** Sensor argumen tool sebelum ditulis ke `agent_audit_log` (tanpa token, string maks. 200 huruf). */
export function sanitizeArgs(args: unknown, maxStrLen = 200): Record<string, unknown> {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return {};
  }
  return sanitizeValue(args, maxStrLen, 0) as Record<string, unknown>;
}

/** Ringkasan hasil tool untuk kolom `result_summary` (1 baris, maks. 200 karakter). */
export function truncateSummary(text: string, maxLen = 200): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return truncateString(singleLine, maxLen);
}

// ---------------------------------------------------------------------------
// Rentang tanggal YYYY-MM-DD
// ---------------------------------------------------------------------------

export function isValidIsoDate(input: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

/** Validasi dan parsing rentang tanggal `dari`..`sampai` (YYYY-MM-DD, dari <= sampai). */
export function parseDateRange(
  dari: string,
  sampai: string,
): { dari: string; sampai: string } | { error: string } {
  const d1 = dari.trim();
  const d2 = sampai.trim();
  if (!isValidIsoDate(d1)) {
    return { error: "Tanggal 'dari' tidak valid. Gunakan format YYYY-MM-DD." };
  }
  if (!isValidIsoDate(d2)) {
    return { error: "Tanggal 'sampai' tidak valid. Gunakan format YYYY-MM-DD." };
  }
  if (d1 > d2) {
    return { error: "Tanggal 'dari' tidak boleh lebih akhir dari 'sampai'." };
  }
  return { dari: d1, sampai: d2 };
}

// ---------------------------------------------------------------------------
// Format output teks ringkas (maks. 50 baris)
// ---------------------------------------------------------------------------

export const MAX_TOOL_LINES = 50;

/** Ratakan teks bebas jadi satu baris ringkas agar aman untuk output baris MCP. */
export function flattenText(s: string | null | undefined, maxLen = 160): string {
  const clean = String(s ?? "")
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean ? truncateString(clean, maxLen) : "";
}

/**
 * Gabungkan baris output dan batasi maksimal `maxLines` (default 50).
 * Bila terpotong, baris terakhir menyebut bahwa output dipotong.
 */
export function formatLines(
  lines: string[],
  maxLines = MAX_TOOL_LINES,
  options?: { itemTotal?: number; itemShown?: number },
): string {
  const normalized = lines.flatMap((line) => line.split(/\r?\n/));
  if (normalized.length <= maxLines) {
    return normalized.join("\n");
  }
  if (maxLines <= 1) {
    return truncateString(normalized[0] ?? "", 200);
  }
  const kept = normalized.slice(0, maxLines - 1);
  const note =
    options?.itemTotal !== undefined && options?.itemShown !== undefined
      ? `… (dipotong: tampil ${options.itemShown} dari ${options.itemTotal} item; persempit pencarian untuk hasil lengkap)`
      : `… (dipotong: tampil ${kept.length} dari ${normalized.length} baris; persempit pencarian untuk hasil lengkap)`;
  return [...kept, note].join("\n");
}

// ---------------------------------------------------------------------------
// Token Bearer & masa berlaku token MCP
// ---------------------------------------------------------------------------

const TOKEN_RE = /^[A-Za-z0-9_-]{32,256}$/;

/** Ekstrak token Bearer dari header Authorization; null bila tidak ada atau format salah. */
export function parseBearerToken(authHeader: string | null | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!match) return null;
  const token = match[1];
  return TOKEN_RE.test(token) ? token : null;
}

/** Tanggal default kedaluwarsa token (YYYY-MM-DD WIB, +90 hari dari hari ini). */
export function defaultTokenExpiryDate(now: Date = new Date(), days = 90): string {
  const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(target);
}

/** Parse input kedaluwarsa form token ("" = tanpa batas, "YYYY-MM-DD" = akhir hari WIB). */
export function parseTokenExpiry(input: string): { expiresAt: string | null } | { error: string } {
  const raw = input.trim();
  if (raw === "") return { expiresAt: null };
  if (!isValidIsoDate(raw)) {
    return { error: "Tanggal kedaluwarsa tidak valid (gunakan YYYY-MM-DD)." };
  }
  const dt = new Date(`${raw}T23:59:59+07:00`);
  if (Number.isNaN(dt.getTime())) {
    return { error: "Tanggal kedaluwarsa tidak valid." };
  }
  return { expiresAt: dt.toISOString() };
}

export type AgentTokenStatus = "aktif" | "kedaluwarsa" | "dicabut";

export function agentTokenStatus(
  row: { revoked_at: string | null; expires_at: string | null },
  nowMs: number = Date.now(),
): AgentTokenStatus {
  if (row.revoked_at) return "dicabut";
  if (row.expires_at && new Date(row.expires_at).getTime() <= nowMs) return "kedaluwarsa";
  return "aktif";
}
