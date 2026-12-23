"use client";

import { useState } from "react";
import { matchesQuery } from "@/lib/search";

export type PickerOption = { id: string; label: string; search: string };

/** Dropdown project dengan kotak cari (nama, lokasi, tag desain, jenis item). */
export function ProjectPicker({
  options,
  value,
  onChange,
  name,
  id,
  disabled,
  required,
}: {
  options: PickerOption[];
  value: string;
  onChange: (id: string) => void;
  name?: string;
  id?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const [query, setQuery] = useState("");
  // Pilihan yang sedang aktif tetap tampil walau tidak cocok dengan pencarian.
  const shown = options.filter((o) => o.id === value || matchesQuery(o.search, query));

  return (
    <div className="space-y-1.5">
      <input
        type="search"
        className="input"
        aria-label="Cari project"
        placeholder="Cari project: nama, lokasi, tag desain, jenis item…"
        value={query}
        disabled={disabled}
        onChange={(e) => {
          const q = e.target.value;
          setQuery(q);
          const hits = options.filter((o) => matchesQuery(o.search, q));
          if (q && hits.length === 1) onChange(hits[0].id);
        }}
      />
      <select
        id={id}
        name={name}
        required={required}
        aria-label={id ? undefined : "Pilih project"}
        className="input"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="" disabled={required}>
          {query ? `${shown.length} project cocok, pilih…` : "Pilih project…"}
        </option>
        {shown.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
