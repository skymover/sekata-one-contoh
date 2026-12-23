"use client";

import dynamic from "next/dynamic";

// Leaflet butuh `window`, jadi hanya dirender di browser.
const loading = () => <div className="h-full w-full animate-pulse bg-line/60" />;

export const ProjectMap = dynamic(() => import("./project-map"), { ssr: false, loading });
export const LocationPicker = dynamic(() => import("./location-picker"), { ssr: false, loading });
