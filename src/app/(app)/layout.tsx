import { Suspense } from "react";
import { ActivityTracker } from "@/components/activity-tracker";
import { Nav } from "@/components/nav";
import { bolehHub, isHubEnabled } from "@/lib/hub";
import { createClient } from "@/lib/supabase/server";
import { UserMenu } from "@/components/user-menu";

export default function AppLayout({ children }: LayoutProps<"/">) {
  if (isHubEnabled()) return <Kerangka hub>{children}</Kerangka>;
  return <Suspense><KerangkaPerUser>{children}</KerangkaPerUser></Suspense>;
}

async function KerangkaPerUser({ children }: { children: React.ReactNode }) {
  const { data } = await (await createClient()).auth.getClaims();
  return <Kerangka hub={bolehHub(data?.claims)}>{children}</Kerangka>;
}

function Kerangka({ hub, children }: { hub: boolean; children: React.ReactNode }) {
  if (!hub) {
    // Hub mati: halaman yang tersisa (Pengguna) tanpa menu Hub.
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <ActivityTracker />
        {/* Halaman Analisis = route handler HTML, jadi harus navigasi penuh. */}
        <a href="/analisis" className="mb-6 inline-block text-gold-700">← Analisis penjualan</a>
        {children}
      </main>
    );
  }
  return (
    <>
      <ActivityTracker />
      <Nav
        userMenu={
          <Suspense fallback={<div className="h-11 w-11" />}>
            <UserMenu />
          </Suspense>
        }
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 md:pt-8 md:pb-12">
        {children}
      </main>
    </>
  );
}
