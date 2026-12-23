import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { NewUserForm } from "./new-user-form";
import { SetupLinkButton } from "./setup-link";
import { TeamToggles } from "./team-toggles";

export const metadata: Metadata = { title: "Pengguna" };

export default function UsersPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Pengguna" />
      <Link href="/admin/aktivitas" className="mb-4 inline-block text-sm text-gold-700">Log aktivitas →</Link>
      <Link href="/admin/ai" className="mb-4 ml-4 inline-block text-sm text-gold-700">Pemakaian AI →</Link>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Users />
      </Suspense>
    </div>
  );
}

async function Users() {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, role, teams").order("created_at");
  const users = (data ?? []) as Profile[];

  return (
    <div className="space-y-8">
      <div className="card divide-y divide-line">
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <span>
              {u.full_name}
              {u.role === "admin" && <span className="badge ml-2 border-gold-400 text-gold-700">Superuser</span>}
            </span>
            <TeamToggles userId={u.id} teams={u.teams} />
            <SetupLinkButton userId={u.id} />
          </div>
        ))}
      </div>
      <NewUserForm />
    </div>
  );
}
