import type { Metadata, Viewport } from "next";
import { Lato } from "next/font/google";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const lato = Lato({
  weight: ["300", "400", "700"],
  style: "normal",
  subsets: ["latin"],
  variable: "--font-lato",
});

/** Splash iPhone (portrait) dari scripts/pwa/make-icons.py: [lebar px, tinggi px, pixel ratio]. */
const SPLASH: [number, number, number][] = [
  [1320, 2868, 3],
  [1206, 2622, 3],
  [1290, 2796, 3],
  [1179, 2556, 3],
  [1284, 2778, 3],
  [1170, 2532, 3],
  [1125, 2436, 3],
  [1242, 2688, 3],
  [828, 1792, 2],
  [750, 1334, 2],
];

export const metadata: Metadata = {
  title: { default: "Sekata One", template: "%s · Sekata One" },
  description: "Peta instalasi, portofolio, dan status project Sekata",
  applicationName: "Sekata One",
  appleWebApp: {
    capable: true,
    title: "Sekata One",
    statusBarStyle: "black-translucent",
    startupImage: SPLASH.map(([w, h, r]) => ({
      url: `/splash/splash-${w}x${h}.png`,
      media: `(device-width: ${w / r}px) and (device-height: ${h / r}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
    })),
  },
  formatDetection: { telephone: false },
  // Next hanya menulis "mobile-web-app-capable"; iOS lama + splash (apple-touch-startup-image) masih butuh versi apple-.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#3a3a3c",
  // Konten boleh sampai ke bawah notch/home bar; header & nav bawah pakai env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${lato.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
