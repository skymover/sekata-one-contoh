import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hashToken } from "@/lib/katalog";
import { TEAMS, type Access, type Team } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import type { Profile } from "@/lib/types";
import { parseBearerToken } from "./helpers";

export type AgentAuthContext = {
  profile: Profile;
  access: Access;
  email: string;
  tokenId: string;
  supabase: SupabaseClient;
};

type CachedSession = {
  accessToken: string;
  refreshAtMs: number;
};

// Cache JWT sesi Supabase per profile_id sampai expires_at - 120 detik agar tidak generateLink tiap request.
const sessionCache = new Map<string, CachedSession>();
const inflightSessions = new Map<string, Promise<string>>();

const LAST_USED_THROTTLE_MS = 60_000;
const REFRESH_MARGIN_SEC = 120;

function normalizeTeams(raw: unknown): Team[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<string>(TEAMS.map((t) => t.key));
  return raw.filter((t): t is Team => typeof t === "string" && valid.has(t));
}

function createUserDataClient(accessToken: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function mintUserAccessToken(profileId: string, email: string): Promise<string> {
  const admin = createAdminClient();
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  const tokenHash = linkData?.properties?.hashed_token;
  if (linkErr || !tokenHash) {
    throw new Error(`Gagal membuat sesi user (${profileId}): ${linkErr?.message ?? "no hashed_token"}`);
  }

  const anon = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: otpData, error: otpErr } = await anon.auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink",
  });
  const session = otpData?.session;
  if (otpErr || !session?.access_token) {
    throw new Error(`Gagal verifikasi sesi user (${profileId}): ${otpErr?.message ?? "no session"}`);
  }

  const expiresAtSec =
    session.expires_at ?? Math.floor(Date.now() / 1000) + (session.expires_in || 3600);
  const refreshAtMs = (expiresAtSec - REFRESH_MARGIN_SEC) * 1000;
  sessionCache.set(profileId, {
    accessToken: session.access_token,
    refreshAtMs,
  });

  return session.access_token;
}

async function getCachedAccessToken(profileId: string, email: string): Promise<string> {
  const cached = sessionCache.get(profileId);
  if (cached && Date.now() < cached.refreshAtMs) {
    return cached.accessToken;
  }

  const pending = inflightSessions.get(profileId);
  if (pending) return pending;

  const promise = mintUserAccessToken(profileId, email).finally(() => {
    inflightSessions.delete(profileId);
  });
  inflightSessions.set(profileId, promise);
  return promise;
}

async function touchLastUsed(tokenId: string, lastUsedAt: string | null) {
  const lastMs = lastUsedAt ? new Date(lastUsedAt).getTime() : 0;
  if (lastUsedAt && Number.isFinite(lastMs) && Date.now() - lastMs < LAST_USED_THROTTLE_MS) {
    return;
  }
  try {
    const admin = createAdminClient();
    const { error } = await admin
      .from("agent_tokens")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", tokenId);
    if (error) {
      console.error("[agent/auth] gagal memperbarui last_used_at:", error.message);
    }
  } catch (err) {
    console.error("[agent/auth] error memperbarui last_used_at:", err);
  }
}

/**
 * Autentikasi request MCP via `Authorization: Bearer <token>`.
 * Mengembalikan konteks user beserta SupabaseClient yang membawa JWT user tersebut (RLS aktif).
 * Mengembalikan null bila token tidak ada, salah, dicabut, kedaluwarsa, atau profil nonaktif/terhapus.
 */
export async function authenticateMcpRequest(request: Request): Promise<AgentAuthContext | null> {
  const rawToken = parseBearerToken(request.headers.get("authorization"));
  if (!rawToken) return null;

  const tokenSha256 = await hashToken(rawToken);
  const admin = createAdminClient();

  const { data: tokenRow, error: tokenErr } = await admin
    .from("agent_tokens")
    .select("id, profile_id, expires_at, revoked_at, last_used_at")
    .eq("token_sha256", tokenSha256)
    .maybeSingle();

  if (tokenErr || !tokenRow) return null;
  if (tokenRow.revoked_at) return null;
  if (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    return null;
  }

  const [profileRes, authUserRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, role, teams")
      .eq("id", tokenRow.profile_id)
      .maybeSingle(),
    admin.auth.admin.getUserById(tokenRow.profile_id),
  ]);

  const profileRow = profileRes.data;
  const authUser = authUserRes.data?.user;
  if (profileRes.error || !profileRow || authUserRes.error || !authUser) {
    return null;
  }
  if (!authUser.email || authUser.deleted_at) {
    return null;
  }
  if (authUser.banned_until && new Date(authUser.banned_until).getTime() > Date.now()) {
    return null;
  }

  const role: Access["role"] = profileRow.role === "admin" ? "admin" : "spv";
  const teams = normalizeTeams(profileRow.teams);
  const profile: Profile = {
    id: profileRow.id,
    full_name: profileRow.full_name ?? "",
    role,
    teams,
  };

  const accessToken = await getCachedAccessToken(profile.id, authUser.email);
  await touchLastUsed(tokenRow.id, tokenRow.last_used_at);

  return {
    profile,
    access: { role, teams },
    email: authUser.email,
    tokenId: tokenRow.id,
    supabase: createUserDataClient(accessToken),
  };
}
