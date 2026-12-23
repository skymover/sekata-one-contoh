import type { MetadataRoute } from "next";
import { isHubEnabled } from "@/lib/hub";

/** PWA: Hub bisa dipasang di HP (Android "Instal aplikasi", iPhone "Tambahkan ke Layar Utama"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Sekata One",
    short_name: "Sekata One",
    description: "Peta instalasi, portofolio, status project, dan survey lapangan Sekata",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#3a3a3c",
    theme_color: "#3a3a3c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: !isHubEnabled() ? [] : [
      { name: "Upload foto", url: "/upload", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Survey baru", url: "/survey/baru", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
