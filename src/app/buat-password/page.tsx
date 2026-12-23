import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth-card";
import { createClient } from "@/lib/supabase/server";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Buat password" };

export default function BuatPasswordPage() {
  return (
    <AuthCard title="Buat password">
      <Suspense fallback={<div className="card h-72" />}>
        <Gate />
      </Suspense>
    </AuthCard>
  );
}

async function Gate() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("must_set_password").eq("id", claims.sub).single();
  if (!profile?.must_set_password) redirect("/");
  return <PasswordForm email={String(claims.email ?? "")} />;
}
