import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { canReadPipeline, canSeeLaporan, canUsePipeline, isReadOnly } from "@/lib/roles";
import { NavLinks, NavLinksView, type ExtraLink } from "./nav-links";

export function Nav({ userMenu }: { userMenu: ReactNode }) {
  return (
    <>
      <header className="on-dark sticky top-[env(safe-area-inset-top)] z-[1000] bg-charcoal text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-stretch gap-4 px-4 lg:gap-8">
          <Link href="/hub" className="flex h-11 shrink-0 items-center self-center rounded-sm">
            {/* Wordmark 900×65 (tanpa "living"). Kecil seperti di sekataliving.co.id: HP 10px (±140px lebar), tablet 11px, desktop 13px. */}
            <Image
              src="/brand/sekata-wordmark-gold.png"
              alt="Sekata"
              width={180}
              height={13}
              loading="eager"
              className="h-[10px] w-auto md:h-[11px] lg:h-[13px]"
            />
          </Link>
          <nav aria-label="Menu utama" className="hidden flex-1 items-stretch md:flex">
            <Suspense fallback={<NavLinksView variant="top" pathname={null} />}>
              <TopNavLinks />
            </Suspense>
          </nav>
          <div className="ml-auto flex items-center md:ml-0">{userMenu}</div>
        </div>
      </header>

      <nav
        aria-label="Menu utama"
        className="on-dark fixed inset-x-0 bottom-0 z-[1000] bg-charcoal pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <Suspense
          fallback={
            <div className="grid grid-cols-5">
              <NavLinksView variant="bottom" pathname={null} />
            </div>
          }
        >
          <BottomNavLinks />
        </Suspense>
      </nav>
    </>
  );
}

/** Nav atas + link sesuai hak akses. Di HP (nav bawah penuh 5 item) link ini ada di menu akun. */
async function TopNavLinks() {
  const user = await getCurrentUser();
  const extra: ExtraLink[] = [];
  if (canReadPipeline(user)) extra.push({ href: "/pipeline", label: "Pipeline" });
  if (canSeeLaporan(user)) extra.push({ href: "/laporan", label: "Laporan" });
  if (canUsePipeline(user)) extra.push({ href: "/pipeline/tempel", label: "Tempel chat" });
  return <NavLinks variant="top" extra={extra} readOnly={isReadOnly(user)} />;
}

/** Nav bawah HP: akun read-only tanpa Upload → 4 kolom. */
async function BottomNavLinks() {
  const readOnly = isReadOnly(await getCurrentUser());
  return (
    <div className={`grid ${readOnly ? "grid-cols-4" : "grid-cols-5"}`}>
      <NavLinks variant="bottom" readOnly={readOnly} />
    </div>
  );
}
