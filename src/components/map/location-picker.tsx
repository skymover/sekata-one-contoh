"use client";

import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from "react-leaflet";
import { FreshMap } from "./fresh-map";
import { DEFAULT_CENTER, PICK_COLOR } from "./types";

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

export default function LocationPicker({
  lat,
  lng,
  onPick,
}: {
  lat: number | null;
  lng: number | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const has = lat !== null && lng !== null;
  return (
    <FreshMap>
      <MapContainer
        center={has ? [lat, lng] : DEFAULT_CENTER}
        zoom={has ? 15 : 11}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler onPick={onPick} />
        {has && (
          <CircleMarker
            center={[lat, lng]}
            radius={10}
            pathOptions={{ color: "#fff", weight: 2, fillColor: PICK_COLOR, fillOpacity: 1 }}
          />
        )}
      </MapContainer>
    </FreshMap>
  );
}
