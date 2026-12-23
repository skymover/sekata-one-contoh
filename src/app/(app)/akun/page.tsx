import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { defaultTokenExpiryDate } from "@/lib/agent/helpers";
import { getCurrentUser } from "@/lib/auth";
import { getAgentTokens } from "@/lib/data";
import { PUSH_EVENTS, wantsEvent, eventAvailable, type NotifPrefs } from "@/lib/push-events";
import { createClient } from "@/lib/supabase/server";
import { NameForm, PasswordForm } from "./forms";
import { McpTokensSection } from "./mcp-tokens";
import { PushSection } from "./push-section";

export const metadata: Metadata = { title: "Akun" };

export default function AkunPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Akun" />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Forms />
      </Suspense>
    </div>
  );
}

async function Forms() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const [tokens, { data: prefRow }] = await Promise.all([
    getAgentTokens(user.id),
    supabase.from("notif_prefs").select("survey_baru, flag, update_status, project_idle").eq("profile_id", user.id).maybeSingle(),
  ]);
  const prefs = (prefRow ?? null) as NotifPrefs | null;
  const pushEvents = PUSH_EVENTS.filter((e) => eventAvailable(user, e.key)).map((e) => ({
    ...e,
    on: wantsEvent(user, prefs, e.key),
  }));
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const now = new Date();
  const defaultExpiresAt = defaultTokenExpiryDate(now);

  return (
    <div className="space-y-8">
      <NameForm fullName={user.full_name} />
      <PasswordForm />
      {vapidKey && <PushSection events={pushEvents} vapidKey={vapidKey} />}
      <McpTokensSection tokens={tokens} defaultExpiresAt={defaultExpiresAt} nowMs={now.getTime()} />
    </div>
  );
}
