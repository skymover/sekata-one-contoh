import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeArgs, truncateSummary } from "./helpers";

export type AuditStatus = "ok" | "denied" | "error";

export type ToolAuditInput = {
  profileId: string;
  tool: string;
  args: unknown;
  status: AuditStatus;
  resultSummary: string;
};

/**
 * Catat pemanggilan tool MCP ke `agent_audit_log` (admin client).
 * Kegagalan menulis audit tidak pernah menggagalkan respons tool.
 */
export async function logToolCall(input: ToolAuditInput): Promise<void> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("agent_audit_log").insert({
      profile_id: input.profileId,
      channel: "cli",
      tool: input.tool,
      args: sanitizeArgs(input.args),
      status: input.status,
      result_summary: truncateSummary(input.resultSummary, 200),
    });
    if (error) {
      console.error("[agent/audit] gagal menulis agent_audit_log:", error.message);
    }
  } catch (err) {
    console.error("[agent/audit] error menulis agent_audit_log:", err);
  }
}
