import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth-card";
import { StartForm } from "./start-form";

export const metadata: Metadata = { title: "Mulai", robots: { index: false }, referrer: "no-referrer" };

export default function MulaiPage({ searchParams }: PageProps<"/mulai">) {
  return (
    <AuthCard title="Selamat datang di Sekata One">
      <Suspense fallback={<div className="card h-40" />}>
        {searchParams.then((sp) => (
          <StartForm token={typeof sp.token === "string" ? sp.token : ""} />
        ))}
      </Suspense>
    </AuthCard>
  );
}
