import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { SurveyForm } from "@/components/survey-form";
import { getCurrentUser } from "@/lib/auth";
import { getSurvey } from "@/lib/data";
import { surveyAccess, toSurveyForm } from "@/lib/survey";
import type { SurveyPhotoView } from "@/lib/types";

export const metadata: Metadata = { title: "Edit survey" };

export default function EditSurveyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Suspense fallback={<Skeleton className="h-96" />}>
        {params.then(({ id }) => (
          <EditSurveyContent id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function EditSurveyContent({ id }: { id: string }) {
  const [user, detail] = await Promise.all([getCurrentUser(), getSurvey(id)]);
  if (!detail) notFound();

  const access = surveyAccess(user, detail.survey);
  if (!access.edit) redirect(`/survey/${id}`);

  const initialPhotos: Record<string, SurveyPhotoView[]> = {};
  for (const b of detail.bidang) {
    initialPhotos[b.id] = b.photos;
  }

  return (
    <>
      <Link href={`/survey/${id}`} className="link tap text-sm">
        ← Detail survey
      </Link>
      <PageHeader title="Edit survey" subtitle={detail.survey.proyek} />
      <SurveyForm
        initialSurveyId={detail.survey.id}
        initialForm={toSurveyForm(detail.survey, detail.bidang)}
        initialStatus={detail.survey.status}
        initialPhotos={initialPhotos}
        currentUserId={user.id}
        canReview={access.review}
        isSpvResetWarning={!access.review && detail.survey.status === "dibaca"}
      />
    </>
  );
}
