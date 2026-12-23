"use client";

import { useSyncExternalStore } from "react";

const rtf = new Intl.RelativeTimeFormat("id", { numeric: "auto" });

function format(iso: string, now: number) {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "baru saja";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return absolute(iso);
}

function absolute(iso: string) {
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

// Jam bersama yang berdetak tiap menit.
function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
}
const getMinute = () => Math.floor(Date.now() / 60_000) * 60_000;
const getServerMinute = () => null;

/** Waktu relatif ("2 jam yang lalu"); di server tampil tanggal biasa. */
export function TimeAgo({ iso }: { iso: string }) {
  const now = useSyncExternalStore(subscribe, getMinute, getServerMinute);
  return (
    <time dateTime={iso} title={new Date(iso).toLocaleString("id-ID")}>
      {now === null ? absolute(iso) : format(iso, now)}
    </time>
  );
}
