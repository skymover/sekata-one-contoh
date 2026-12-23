import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = {
  title: { default: "Katalog Material · Sekata", template: "%s · Sekata" },
  robots: { index: false, follow: false },
};

export default function PublicKatalogLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="on-dark sticky top-[env(safe-area-inset-top)] z-[1000] bg-charcoal text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Image
            src="/brand/sekata-wordmark-gold.png"
            alt="Sekata"
            width={180}
            height={13}
            loading="eager"
            className="h-[10px] w-auto md:h-[11px] lg:h-[13px]"
          />
          <span className="text-xs tracking-[0.18em] text-gold-300 uppercase">Katalog material</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-12 md:pt-8">{children}</main>
    </>
  );
}
