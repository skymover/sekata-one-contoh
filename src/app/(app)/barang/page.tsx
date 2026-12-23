import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth";
import { getProjectSearch, getProjects } from "@/lib/data";
import { canBatchUpdate } from "@/lib/roles";
import { BatchForm } from "./batch-form";

export const metadata: Metadata = { title: "Barang & tagihan" };

export default function BarangPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Update barang & tagihan"
        subtitle="Pilih beberapa project sekaligus, misalnya satu batch pesanan yang tiba bersamaan."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Batch />
      </Suspense>
    </div>
  );
}

async function Batch() {
  const user = await getCurrentUser();
  if (!canBatchUpdate(user)) redirect("/");
  const projects = (await getProjects()).filter((p) => p.status !== "done" || p.billing !== "lunas");
  const search = await getProjectSearch(projects);
  return (
    <BatchForm
      projects={projects.map((p) => ({
        id: p.id,
        name: p.name,
        city: p.city,
        stage: p.stage,
        stage_partial: p.stage_partial,
        billing: p.billing,
        done: p.status === "done",
        search: search.get(p.id) ?? "",
      }))}
    />
  );
}
