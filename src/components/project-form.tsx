"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/actions/auth";
import { XIcon } from "@/components/icons";
import { LocationPicker } from "@/components/map";
import { ITEMS, SUPPLY_LABEL, type CustomItem, type ItemType, type Supply } from "@/lib/stages";
import { STATUS_LABEL, STATUS_ORDER, type DesignTag, type Project } from "@/lib/types";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Terima "lat, lng" yang di-copy dari Google Maps. */
function parseCoords(text: string): [number, number] | null {
  const m = text.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

export function ProjectForm({
  action,
  project,
  tags,
  spvs,
}: {
  action: Action;
  project?: Project;
  tags: DesignTag[];
  spvs: { id: string; full_name: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [lat, setLat] = useState<number | null>(project?.lat ?? null);
  const [lng, setLng] = useState<number | null>(project?.lng ?? null);
  const [itemTypes, setItemTypes] = useState<ItemType[]>(project?.item_types ?? []);
  const [customItems, setCustomItems] = useState<CustomItem[]>(project?.custom_items ?? []);
  const hasCustomSupply = itemTypes.includes("custom") || customItems.some((i) => i.supply === "custom");
  const [designTags, setDesignTags] = useState<string[]>(project?.design_tags ?? []);

  return (
    <form action={formAction} className="space-y-8">
      <section className="card space-y-4 p-4">
        <h2 className="text-sm font-bold">Info project</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Nama project *" name="name" defaultValue={project?.name} required />
          <Field label="Kota / area (publik)" name="city" defaultValue={project?.city} placeholder="Jakarta Selatan" />
          <div>
            <label className="label" htmlFor="status">Status</label>
            <select id="status" name="status" className="input" defaultValue={project?.status ?? "ongoing"}>
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <div className="label">Jenis barang (boleh lebih dari satu, menentukan alur tahap)</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ITEMS.map((it) => (
                <label
                  key={it.key}
                  className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-3 text-sm transition-colors duration-150 ease-out hover:bg-bg has-checked:border-charcoal"
                >
                  <input
                    type="checkbox"
                    name="item_types"
                    value={it.key}
                    checked={itemTypes.includes(it.key)}
                    onChange={(e) =>
                      setItemTypes((l) => (e.target.checked ? [...l, it.key] : l.filter((x) => x !== it.key)))
                    }
                  />
                  <span>
                    <span className="block font-bold">{it.label}</span>
                    <span className="block text-xs text-muted">{it.desc}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-2 space-y-2">
              {customItems.map((it, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    name="custom_item_name"
                    aria-label="Nama item lain"
                    className="input min-w-0 flex-1"
                    placeholder="Item lain, mis. Kaca film dekoratif"
                    value={it.name}
                    onChange={(e) =>
                      setCustomItems((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                    }
                  />
                  <select
                    name="custom_item_supply"
                    aria-label="Pengadaan item"
                    className="input w-auto"
                    value={it.supply}
                    onChange={(e) =>
                      setCustomItems((l) =>
                        l.map((x, j) => (j === i ? { ...x, supply: e.target.value as Supply } : x)),
                      )
                    }
                  >
                    {(Object.keys(SUPPLY_LABEL) as Supply[]).map((s) => (
                      <option key={s} value={s}>
                        {SUPPLY_LABEL[s]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn-ghost px-3"
                    aria-label="Hapus item"
                    onClick={() => setCustomItems((l) => l.filter((_, j) => j !== i))}
                  >
                    <XIcon width={16} height={16} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="link tap text-sm"
                onClick={() => setCustomItems((l) => [...l, { name: "", supply: "ready" }])}
              >
                + Item lain (barang yang tidak ada di daftar)
              </button>
            </div>
            {hasCustomSupply && (
              <label className="check-row mt-2">
                <input type="checkbox" name="premium_material" defaultChecked={project?.premium_material} />
                Material premium untuk custom (perlu indent material)
              </label>
            )}
          </div>
          <Field label="No. QUO" name="quo_no" defaultValue={project?.quo_no} placeholder="QUO/KMP-RY/2610-001" />
          <Field label="No. RO" name="ro_no" defaultValue={project?.ro_no} placeholder="RO/KMP-ES/2610-114" />
          <div>
            <Field label="Rencana pasang (opsional)" name="install_date" type="date" defaultValue={project?.install_date} />
            <label className="check-row mt-2">
              <input type="checkbox" name="install_confirmed" defaultChecked={project?.install_confirmed} />
              Jadwal sudah pasti
            </label>
          </div>
        </div>
        <div>
          <div className="label">Jenis desain (boleh lebih dari satu, semua foto project ikut tag ini)</div>
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => {
              const on = designTags.includes(t.slug);
              return (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setDesignTags((d) => (on ? d.filter((x) => x !== t.slug) : [...d, t.slug]))
                  }
                  className={`chip ${on ? "border-gold-400 bg-gold-400 text-charcoal" : "hover:bg-bg"}`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {designTags.map((t) => (
            <input key={t} type="hidden" name="design_tags" value={t} />
          ))}
        </div>
        <div>
          <div className="label">SPV penanggung jawab (project muncul di beranda SPV ini)</div>
          {spvs.length === 0 ? (
            <p className="text-xs text-muted">Belum ada akun SPV.</p>
          ) : (
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {spvs.map((s) => (
                <label key={s.id} className="check-row">
                  <input
                    type="checkbox"
                    name="spv_ids"
                    value={s.id}
                    defaultChecked={project?.spv_ids.includes(s.id)}
                  />
                  {s.full_name}
                </label>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="card space-y-4 p-4">
        <div>
          <h2 className="text-sm font-bold">Info internal</h2>
          <p className="text-xs text-muted">Tidak akan tampil saat mode publik nanti.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Nama client" name="client_name" defaultValue={project?.client_name} />
          <Field label="Alamat" name="address" defaultValue={project?.address} />
        </div>
        <div>
          <label className="label" htmlFor="notes">Catatan</label>
          <textarea id="notes" name="notes" rows={3} className="input" defaultValue={project?.notes ?? ""} />
        </div>
      </section>

      {/* Versi publik disembunyikan dulu (semua masih internal); nilainya tetap disimpan. */}
      <input type="hidden" name="public_title" value={project?.public_title ?? ""} />

      <section className="card space-y-3 p-4">
        <div>
          <h2 className="text-sm font-bold">Titik peta</h2>
          <p className="text-xs text-muted">
            Klik di peta, atau paste koordinat dari Google Maps. Kosongkan kalau mau diisi otomatis dari GPS foto.
          </p>
        </div>
        <input
          className="input tabular-nums"
          aria-label="Koordinat (lat, lng)"
          placeholder="-6.2615, 106.7810"
          value={lat !== null && lng !== null ? `${lat}, ${lng}` : ""}
          onChange={(e) => {
            if (e.target.value.trim() === "") {
              setLat(null);
              setLng(null);
              return;
            }
            const c = parseCoords(e.target.value);
            if (c) {
              setLat(c[0]);
              setLng(c[1]);
            }
          }}
        />
        <input type="hidden" name="lat" value={lat ?? ""} />
        <input type="hidden" name="lng" value={lng ?? ""} />
        <div className="h-72 overflow-hidden rounded-lg border border-line">
          <LocationPicker
            lat={lat}
            lng={lng}
            onPick={(a, b) => {
              setLat(a);
              setLng(b);
            }}
          />
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Menyimpan…" : project ? "Simpan perubahan" : "Buat project"}
        </button>
        {state?.error && (
          <span role="alert" className="text-sm text-red-700">
            {state.error}
          </span>
        )}
        {state?.ok && <span className="text-sm text-done">{state.ok}</span>}
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  defaultValue,
  ...props
}: {
  label: string;
  name: string;
  defaultValue?: string | number | null;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue">) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <input id={name} name={name} className="input" defaultValue={defaultValue ?? ""} {...props} />
    </div>
  );
}
