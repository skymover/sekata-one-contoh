import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { leadAiProvider } from "@/lib/ai-lead";
import { requirePipelineUser } from "@/lib/auth";
import { picForName, todayJakarta } from "@/lib/lead";
import { TempelChat } from "./tempel-chat";

export const metadata: Metadata = { title: "Tempel chat WA" };

export default function TempelChatPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Tempel chat WA"
        subtitle="Tempel potongan chat WhatsApp, AI mengisi data calon klien. Cek dulu, lalu salin barisnya ke tab Pipeline."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Tempel />
      </Suspense>
    </div>
  );
}

async function Tempel() {
  const user = await requirePipelineUser();
  const ai = leadAiProvider();
  return (
    <TempelChat
      today={todayJakarta()}
      defaultPic={picForName(user.full_name)}
      aiLabel={ai ? (ai.name === "gemini" ? `Gemini (${ai.model})` : "Claude") : null}
    />
  );
}
