"use client";

import { useEffect } from "react";
import { IDLE_MENIT } from "@/lib/sesi";

/** Selama user aktif, beri tanda tiap 2 menit supaya sesi tidak habis. Tidak mencatat halaman yang dibuka. */
export function ActivityTracker() {
  useEffect(() => {
    let last = Date.now(), sent = last;
    const mark = () => { last = Date.now(); };
    const events = ["pointerdown", "pointermove", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true, capture: true }));
    const id = setInterval(async () => {
      // Lama didiamkan: tanya dulu, jangan langsung muat ulang (muat ulang dihitung aktivitas dan memperpanjang sesi).
      if (Date.now() - last > (IDLE_MENIT + 3) * 60_000) {
        const c = await fetch("/api/sesi").catch(() => null);
        if (c?.status === 401) location.reload();
        return;
      }
      if (last <= sent) return;
      sent = Date.now();
      const r = await fetch("/api/sesi", { method: "POST" }).catch(() => null);
      if (r?.status === 401) location.reload();
    }, 120_000);
    return () => {
      clearInterval(id);
      events.forEach((e) => window.removeEventListener(e, mark, { capture: true }));
    };
  }, []);
  return null;
}
