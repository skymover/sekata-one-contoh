"use client";

import { useEffect } from "react";

/** Daftarkan service worker (hanya build produksi; di `next dev` SW bikin cache membingungkan). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
