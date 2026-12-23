"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteSellPrice, saveSellPrice } from "@/actions/katalog";
import {
  SELL_PRICE_KINDS,
  SELL_PRICE_KIND_LABEL,
  emptySellPriceForm,
  formatDiskon,
  formatRupiah,
  type SellPriceForm,
  type SellPriceKind,
} from "@/lib/katalog";
import type { SellPriceItem } from "@/lib/types";

type MaterialOption = { id: string; slug: string; kode: string; nama: string; aktif: boolean };

function toSellPriceForm(item: SellPriceItem): SellPriceForm {
  return {
    kind: item.kind,
    materialId: item.material_id ?? "",
    label: item.label,
    harga: String(item.harga),
    satuan: item.satuan,
    diskonPersen: String(item.diskon_persen ?? 0),
    minCharge: item.min_charge === null ? "" : String(item.min_charge),
    catatan: item.catatan ?? "",
    aktif: item.aktif,
    urut: String(item.urut ?? 0),
  };
}

export function KatalogSellPrices({
  items,
  materials,
  canEdit,
}: {
  items: SellPriceItem[];
  materials: MaterialOption[];
  canEdit: boolean;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SellPriceForm>(() => emptySellPriceForm("material"));
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function openAdd(kind: SellPriceKind) {
    setEditingId(null);
    setForm(emptySellPriceForm(kind));
    setFeedback(null);
    setFormOpen(true);
  }

  function openEdit(item: SellPriceItem) {
    setEditingId(item.id);
    setForm(toSellPriceForm(item));
    setFeedback(null);
    setFormOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    start(async () => {
      const res = await saveSellPrice(editingId, form);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFormOpen(false);
      setEditingId(null);
      setFeedback({ type: "ok", text: editingId ? "Harga jual diperbarui." : "Harga jual ditambahkan." });
    });
  }

  function handleDelete(item: SellPriceItem) {
    if (!window.confirm(`Hapus harga jual "${item.label}"?`)) return;
    setFeedback(null);
    start(async () => {
      const res = await deleteSellPrice(item.id);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "ok", text: "Harga jual dihapus." });
      }
    });
  }

  return (
    <div className="space-y-8">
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
            <h2 className="text-sm font-bold">{editingId ? "Edit harga jual" : "Tambah harga jual"}</h2>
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="label" htmlFor="sp-kind">
                Kelompok *
              </label>
              <select
                id="sp-kind"
                name="kind"
                className="input"
                value={form.kind}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as SellPriceKind }))}
              >
                {SELL_PRICE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {SELL_PRICE_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="sp-label">
                Label *
              </label>
              <input
                id="sp-label"
                name="label"
                type="text"
                required
                autoComplete="off"
                className="input"
                placeholder="Contoh: Vinyl / Instalasi luar kota…"
                value={form.label}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="sp-material">
                Material tertaut (opsional)
              </label>
              <select
                id="sp-material"
                name="materialId"
                className="input"
                value={form.materialId}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, materialId: e.target.value }))}
              >
                <option value="">— Umum / tidak tertaut —</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.kode}
                    {m.nama ? ` — ${m.nama}` : ""}
                    {!m.aktif ? " (Nonaktif)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="sp-harga">
                Harga (Rp) *
              </label>
              <input
                id="sp-harga"
                name="harga"
                type="text"
                inputMode="decimal"
                required
                autoComplete="off"
                className="input tabular-nums"
                placeholder="895000…"
                value={form.harga}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, harga: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="sp-satuan">
                Satuan *
              </label>
              <input
                id="sp-satuan"
                name="satuan"
                type="text"
                required
                autoComplete="off"
                className="input"
                placeholder="m2…"
                value={form.satuan}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, satuan: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="sp-diskon">
                Diskon (%)
              </label>
              <input
                id="sp-diskon"
                name="diskonPersen"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className="input tabular-nums"
                placeholder="0…"
                value={form.diskonPersen}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, diskonPersen: e.target.value }))}
              />
            </div>

            {form.kind === "instalasi" && (
              <div>
                <label className="label" htmlFor="sp-min-charge">
                  Minimum charge (Rp)
                </label>
                <input
                  id="sp-min-charge"
                  name="minCharge"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className="input tabular-nums"
                  placeholder="850000…"
                  value={form.minCharge}
                  disabled={pending}
                  onChange={(e) => setForm((f) => ({ ...f, minCharge: e.target.value }))}
                />
              </div>
            )}

            <div>
              <label className="label" htmlFor="sp-urut">
                Urut
              </label>
              <input
                id="sp-urut"
                name="urut"
                type="number"
                inputMode="numeric"
                className="input tabular-nums"
                value={form.urut}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, urut: e.target.value }))}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="label" htmlFor="sp-catatan">
                Catatan
              </label>
              <input
                id="sp-catatan"
                name="catatan"
                type="text"
                autoComplete="off"
                className="input"
                placeholder="Keterangan tambahan untuk sales…"
                value={form.catatan}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))}
              />
            </div>
          </div>

          <label className="check-row rounded-lg border border-line px-3 py-2">
            <input
              type="checkbox"
              checked={form.aktif}
              disabled={pending}
              onChange={(e) => setForm((f) => ({ ...f, aktif: e.target.checked }))}
            />
            <span>Aktif</span>
          </label>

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

      {SELL_PRICE_KINDS.map((kind) => {
        const group = items.filter((i) => i.kind === kind);
        return (
          <section key={kind} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="section-title mb-0">
                Harga {SELL_PRICE_KIND_LABEL[kind].toLowerCase()} ({group.length})
              </h2>
              {canEdit && (
                <button type="button" onClick={() => openAdd(kind)} className="btn-ghost">
                  + Tambah {SELL_PRICE_KIND_LABEL[kind].toLowerCase()}
                </button>
              )}
            </div>

            {group.length === 0 ? (
              <p className="card p-6 text-center text-sm text-muted">
                Belum ada daftar harga {SELL_PRICE_KIND_LABEL[kind].toLowerCase()}.
              </p>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="space-y-3 md:hidden">
                  {group.map((item) => (
                    <div key={item.id} className="card space-y-2 p-4 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold">{item.label}</div>
                        {!item.aktif && <span className="badge border-line bg-bg text-muted">Nonaktif</span>}
                      </div>

                      <div className="text-base font-bold tabular-nums">
                        {formatRupiah(item.harga)}
                        <span className="text-xs font-normal text-muted"> / {item.satuan}</span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
                        {item.diskon_persen > 0 && <span>Diskon: {formatDiskon(item.diskon_persen)}</span>}
                        {kind === "instalasi" && item.min_charge !== null && (
                          <span>Min. charge: {formatRupiah(item.min_charge)}</span>
                        )}
                      </div>

                      {item.material && (
                        <div className="text-xs">
                          Material:{" "}
                          <Link href={`/katalog/${item.material.slug}`} className="link font-bold">
                            {item.material.kode}
                            {item.material.nama ? ` — ${item.material.nama}` : ""}
                          </Link>
                        </div>
                      )}

                      {item.catatan && <p className="text-xs text-muted">{item.catatan}</p>}

                      {canEdit && (
                        <div className="flex flex-wrap gap-2 border-t border-line pt-2">
                          <button type="button" disabled={pending} onClick={() => openEdit(item)} className="btn-ghost">
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleDelete(item)}
                            className="btn-ghost text-red-700"
                          >
                            Hapus
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="card hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-line bg-bg text-xs text-muted uppercase">
                        <th className="px-3 py-2.5">Label</th>
                        <th className="px-3 py-2.5">Material</th>
                        <th className="px-3 py-2.5 text-right">Harga</th>
                        <th className="px-3 py-2.5">Satuan</th>
                        <th className="px-3 py-2.5 text-right">Diskon</th>
                        {kind === "instalasi" && <th className="px-3 py-2.5 text-right">Min. charge</th>}
                        <th className="px-3 py-2.5">Status &amp; catatan</th>
                        {canEdit && <th className="px-3 py-2.5 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {group.map((item) => (
                        <tr key={item.id} className="align-top">
                          <td className="px-3 py-3 font-bold">{item.label}</td>
                          <td className="px-3 py-3">
                            {item.material ? (
                              <Link href={`/katalog/${item.material.slug}`} className="link font-bold">
                                {item.material.kode}
                                {item.material.nama ? ` — ${item.material.nama}` : ""}
                              </Link>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-bold whitespace-nowrap tabular-nums">
                            {formatRupiah(item.harga)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">{item.satuan}</td>
                          <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                            {item.diskon_persen > 0 ? formatDiskon(item.diskon_persen) : "—"}
                          </td>
                          {kind === "instalasi" && (
                            <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                              {item.min_charge !== null ? formatRupiah(item.min_charge) : "—"}
                            </td>
                          )}
                          <td className="px-3 py-3 text-xs text-muted">
                            {!item.aktif && (
                              <span className="badge mb-1 border-line bg-bg text-muted">Nonaktif</span>
                            )}
                            <div>{item.catatan || (item.aktif ? "—" : "")}</div>
                          </td>
                          {canEdit && (
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => openEdit(item)}
                                  className="btn-ghost min-h-9 px-2.5 text-xs"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => handleDelete(item)}
                                  className="btn-ghost min-h-9 px-2.5 text-xs text-red-700"
                                >
                                  Hapus
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
