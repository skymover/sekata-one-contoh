import type { Metadata } from "next";
import Image from "next/image";
import { Lato } from "next/font/google";
import { Suspense } from "react";
import { isHubEnabled } from "@/lib/hub";
import { LoginForm } from "./login-form";

// Italic cuma dipakai tagline ini: satu file (300 italic), dimuat & di-preload di /login saja.
const latoLightItalic = Lato({ weight: "300", style: "italic", subsets: ["latin"] });

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <h1>
            {/* Logo 800×186; ditampilkan setinggi 52px. */}
            <Image
              src="/brand/sekata-logo-black.png"
              alt="Sekata"
              width={224}
              height={52}
              loading="eager"
              className="h-13 w-auto"
            />
          </h1>
          <p className={`${latoLightItalic.className} mt-5 text-muted`}>{isHubEnabled() ? "Peta instalasi & status project" : "One"}</p>
        </div>
        <Suspense fallback={<div className="card h-72" />}>
          {searchParams.then((sp) => (
            <>
              {sp.habis && <p role="status" className="mb-4 text-center text-sm text-muted">Sesi berakhir karena tidak aktif. Silakan masuk lagi.</p>}
              <LoginForm next={typeof sp.next === "string" ? sp.next : "/"} />
            </>
          ))}
        </Suspense>
      </div>
    </div>
  );
}
