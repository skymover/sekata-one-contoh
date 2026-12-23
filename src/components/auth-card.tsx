import Image from "next/image";
import type { ReactNode } from "react";

/** Bingkai halaman sebelum masuk: logo + satu kartu. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <Image src="/brand/sekata-logo-black.png" alt="Sekata" width={224} height={52} loading="eager" className="mx-auto h-13 w-auto" />
        <h1 className="mt-6 mb-6 text-center text-xl font-light">{title}</h1>
        {children}
      </div>
    </div>
  );
}
