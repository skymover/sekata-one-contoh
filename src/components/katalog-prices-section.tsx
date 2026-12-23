"use client";

import { useState, useTransition } from "react";
import { deleteMaterialPrice, moveMaterialPrice, saveMaterialPrice } from "@/actions/katalog";
import {
  emptyMaterialPriceForm,
  formatTanggalWIB,
  parseNilaiTeks,
  type MaterialPriceForm,
} from "@/lib/katalog";
import type { MaterialPrice } from "@/lib/types";

export function KatalogPricesSection({
  materialId,
  prices,
  canEdit,
}: {
  materialId: string;
  prices: MaterialPrice[];
  canEdit: boolean;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MaterialPriceForm>(() => emptyMaterialPriceForm(prices.length + 1));
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function openAdd() {
    setEditingId(null);
    setForm(emptyMaterialPriceForm(prices.length + 1));
    setFeedback(null);
    setFormOpen(true);
  }

  function openEdit(p: MaterialPrice) {
    setEditingId(p.id);
    setForm({
      label: p.label,
      nilaiTeks: p.nilai_teks,
      sumber: p.sumber ?? "",
      urut: String(p.urut),
    });
    setFeedback(null);
    setFormOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    start(async () => {
      const res = await saveMaterialPrice(materialId, editingId, form);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFormOpen(false);
      setEditingId(null);
      setFeedback({ type: "ok", text: editingId ? "Harga modal diperbarui." : "Harga modal ditambahkan." });
    });
  }

  function handleMove(priceId: string, dir: -1 | 1) {
    setFeedback(null);
    start(async () => {
      const res = await moveMaterialPrice(materialId, priceId, dir);
      if (res.error) setFeedback({ type: "error", text: res.error });
    });
  }

  function handleDelete(p: MaterialPrice) {
    if (!window.confirm(`Hapus harga modal "${p.label}"?`)) return;
    setFeedback(null);
    start(async () => {
      const res = await deleteMaterialPrice(p.id);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "ok", text: "Harga modal dihapus." });
      }
    });
  }

  const parsedPreview = parseNilaiTeks(form.nilaiTeks);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="section-title mb-1">Harga modal / supplier ({prices.length})</h2>
          <p className="text-xs text-muted">Khusus admin &amp; Owner. Tidak pernah tampil ke sales maupun klien.</p>
        </div>
        {canEdit && !formOpen && (
          <button type="button" onClick={openAdd} className="btn-primary">
            + Tambah harga modal
          </button>
        )}
      </div>

      {feedback && (
        <p
          aria-live="polite"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-done/30 bg-done/10 text-ink"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {canEdit && formOpen && (
        <form onSubmit={handleSubmit} className="card space-y-4 p-4">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
            <h3 className="text-sm font-bold">{editingId ? "Edit harga modal" : "Tambah harga modal"}</h3>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="btn-ghost min-h-9 px-3 text-xs"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="mp-label">
                Label *
              </label>
              <input
                id="mp-label"
                name="label"
                type="text"
                required
                autoComplete="off"
                className="input"
                placeholder="Contoh: Roll lebar 137 cm…"
                value={form.label}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="mp-nilai-teks">
                Nilai harga (teks) *
              </label>
              <input
                id="mp-nilai-teks"
                name="nilaiTeks"
                type="text"
                required
                autoComplete="off"
                className="input tabular-nums"
                placeholder="Contoh: Rp 2.300.000/m²…"
                value={form.nilaiTeks}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, nilaiTeks: e.target.value }))}
              />
              {form.nilaiTeks.trim() && (
                <p className="mt-1 text-xs text-muted tabular-nums">
                  {parsedPreview.nilai !== null
                    ? `Terbaca: ${parsedPreview.nilai.toLocaleString("id-ID")}${parsedPreview.satuan ? ` / ${parsedPreview.satuan}` : ""}`
                    : "Angka tidak terdeteksi — tetap disimpan persis sebagai teks."}
                </p>
              )}
            </div>

            <div>
              <label className="label" htmlFor="mp-sumber">
                Sumber / kutipan
              </label>
              <input
                id="mp-sumber"
                name="sumber"
                type="text"
                autoComplete="off"
                className="input"
                placeholder="Contoh: Supplier Contoh SQ.2026.01.00001…"
                value={form.sumber}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, sumber: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="mp-urut">
                Urut
              </label>
              <input
                id="mp-urut"
                name="urut"
                type="number"
                inputMode="numeric"
                className="input tabular-nums"
                value={form.urut}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, urut: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="btn-ghost"
            >
              Batal
            </button>
            <button type="submit" disabled={pending} className="btn-primary">
              {pending ? "Menyimpan…" : editingId ? "Simpan perubahan" : "Simpan harga"}
            </button>
          </div>
        </form>
      )}

      {prices.length === 0 ? (
        <p className="card p-6 text-center text-sm text-muted">Belum ada catatan harga modal.</p>
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {prices.map((p, idx) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="font-bold">{p.label}</div>
                <div className="text-base font-bold text-ink tabular-nums">{p.nilai_teks}</div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                  {p.sumber && <span>Sumber: {p.sumber}</span>}
                  <span className="tabular-nums">Diperbarui {formatTanggalWIB(p.updated_at)}</span>
                </div>
              </div>

              {canEdit && (
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pending || idx === 0}
                    onClick={() => handleMove(p.id, -1)}
                    aria-label={`Naikkan ${p.label}`}
                    className="btn-ghost min-h-11 min-w-11 px-2.5"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={pending || idx === prices.length - 1}
                    onClick={() => handleMove(p.id, 1)}
                    aria-label={`Turunkan ${p.label}`}
                    className="btn-ghost min-h-11 min-w-11 px-2.5"
                  >
                    ↓
                  </button>
                  <button type="button" disabled={pending} onClick={() => openEdit(p)} className="btn-ghost">
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => handleDelete(p)}
                    className="btn-ghost text-red-700"
                  >
                    Hapus
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
