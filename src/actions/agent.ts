"use server";

import { randomBytes } from "node:crypto";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultTokenExpiryDate, parseTokenExpiry } from "@/lib/agent/helpers";
import { getHubUser } from "@/lib/auth";
import { hashToken } from "@/lib/katalog";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AgentTokenItem } from "@/lib/types";

const createTokenSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Label token wajib diisi.")
    .max(120, "Label token terlalu panjang (maks. 120 huruf)."),
  expiresAt: z.string().max(40).optional(),
});

/** Buat token MCP pribadi baru untuk user yang sedang login (termasuk akun read-only). */
export async function createAgentToken(input: {
  label: string;
  expiresAt?: string;
}): Promise<{ token?: string; item?: AgentTokenItem; error?: string }> {
  const user = await getHubUser();
  const parsed = createTokenSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const rawExpiry =
    parsed.data.expiresAt === undefined ? defaultTokenExpiryDate() : parsed.data.expiresAt;
  const expiry = parseTokenExpiry(rawExpiry);
  if ("error" in expiry) {
    return { error: expiry.error };
  }

  const token = randomBytes(32).toString("base64url");
  const tokenSha256 = await hashToken(token);

  const admin = createAdminClient();
  const { data: created, error } = await admin
    .from("agent_tokens")
    .insert({
      profile_id: user.id,
      token_sha256: tokenSha256,
      label: parsed.data.label,
      expires_at: expiry.expiresAt,
    })
    .select("id, label, expires_at, revoked_at, last_used_at, created_at")
    .single();

  if (error || !created) {
    return { error: error ? `Gagal membuat token: ${error.message}` : "Gagal membuat token." };
  }

  revalidatePath("/akun");
  refresh();
  return { token, item: created as AgentTokenItem };
}

/** Cabut token MCP milik user yang sedang login. */
export async function revokeAgentToken(tokenId: string): Promise<{ error?: string }> {
  const user = await getHubUser();
  if (!z.uuid().safeParse(tokenId).success) {
    return { error: "Token tidak valid." };
  }

  const admin = createAdminClient();
  const { data: updated, error } = await admin
    .from("agent_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", tokenId)
    .eq("profile_id", user.id)
    .is("revoked_at", null)
    .select("id");

  if (error) {
    return { error: `Gagal mencabut token: ${error.message}` };
  }
  if (!updated?.length) {
    return { error: "Token tidak ditemukan atau sudah dicabut." };
  }

  revalidatePath("/akun");
  refresh();
  return {};
}
