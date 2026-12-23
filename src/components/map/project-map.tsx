"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import Link from "next/link";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { STATUS_LABEL } from "@/lib/types";
import { FreshMap } from "./fresh-map";
import { DEFAULT_CENTER, STATUS_COLOR, type MapProject } from "./types";

function FitBounds({ projects }: { projects: MapProject[] }) {
  const map = useMap();
  useEffect(() => {
    if (projects.length === 0) return;
    if (projects.length === 1) {
      map.setView([projects[0].lat, projects[0].lng], 14);
      return;
    }
    const bounds = L.latLngBounds(projects.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  }, [map, projects]);
  return null;
}

export default function ProjectMap({ projects }: { projects: MapProject[] }) {
  return (
    <FreshMap>
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={11}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds projects={projects} />
        {projects.map((p) => (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lng]}
            radius={10}
            pathOptions={{
              color: "#fff",
              weight: 2,
              fillColor: STATUS_COLOR[p.status],
              fillOpacity: 0.95,
            }}
          >
            <Popup minWidth={240}>
              <div className="space-y-2">
                <div>
                  <div className="text-sm font-bold">{p.name}</div>
                  <div className="text-xs text-muted">
                    {[p.city, STATUS_LABEL[p.status], `${p.photoCount} foto`]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                {p.thumbs.length > 0 && (
                  <div className="grid grid-cols-2 gap-1">
                    {p.thumbs.map((src) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={src}
                        src={src}
                        alt=""
                        className="aspect-square w-full rounded object-cover"
                      />
                    ))}
                  </div>
                )}
                <Link href={`/projects/${p.id}`} className="link tap text-sm font-bold">
                  Buka project →
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </FreshMap>
  );
}
