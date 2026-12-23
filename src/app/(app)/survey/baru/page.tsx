import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { SurveyForm } from "@/components/survey-form";
import { getCurrentUser } from "@/lib/auth";
import { canReviewSurvey, canWriteSurvey } from "@/lib/roles";
import { emptySurvey, todayWIB } from "@/lib/survey";

export const metadata: Metadata = { title: "Survey baru" };

export default function NewSurveyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/survey" className="link tap text-sm">
        ← Daftar survey
      </Link>
      <PageHeader title="Survey baru" subtitle="Catat ukuran bidang, kondisi dinding, dan akses lokasi." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewSurveyContent />
      </Suspense>
    </div>
  );
}

async function NewSurveyContent() {
  const user = await getCurrentUser();
  if (!canWriteSurvey(user)) redirect("/survey");

  return (
    <SurveyForm
      initialSurveyId={null}
      initialForm={emptySurvey(todayWIB(), user.full_name)}
      currentUserId={user.id}
      canReview={canReviewSurvey(user)}
    />
  );
}
