"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";

// cacheComponents menyimpan halaman yang ditinggalkan di <Activity> tersembunyi:
// effect cleanup react-leaflet sudah map.remove(), tapi instance lamanya dipakai
// lagi saat halaman tampil → "Map container is being reused". Jadi peta dilepas
// saat tersembunyi dan dibuat baru (key baru) tiap kali tampil.
export function FreshMap({ children }: { children: ReactNode }) {
  const [gen, setGen] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- remount disengaja tiap halaman tampil
    setGen((g) => g + 1);
    return () => setGen(0);
  }, []);
  if (!gen) return <div className="h-full w-full animate-pulse bg-line/60" />;
  return <Fragment key={gen}>{children}</Fragment>;
}
