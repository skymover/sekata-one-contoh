"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteRiwayat, saveRiwayat } from "@/actions/katalog";
import { RiwayatHasilBadge } from "@/components/katalog-badges";
import {
  RIWAYAT_HASIL,
  RIWAYAT_HASIL_LABEL,
  RIWAYAT_TIPE,
  emptyRiwayatForm,
  formatTanggalRiwayat,
  toRiwayatForm,
  type RiwayatForm,
  type RiwayatHasil,
  type RiwayatTipe,
} from "@/lib/katalog";
import type { MaterialHistoryItem } from "@/lib/types";

export function KatalogRiwayatSection({
  materialId,
  rows,
  canAdd,
  currentUserId,
  isAdmin,
}: {
  materialId: string;
  rows: MaterialHistoryItem[];
  canAdd: boolean;
  currentUserId: string;
  isAdmin: boolean;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RiwayatForm>(emptyRiwayatForm);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const canEditRow = (r: MaterialHistoryItem) =>
    isAdmin || (canAdd && r.created_by !== null && r.created_by === currentUserId);

  function openAdd() {
    setEditingId(null);
    setForm(emptyRiwayatForm());
    setFeedback(null);
    setFormOpen(true);
  }

  function openEdit(r: MaterialHistoryItem) {
    setEditingId(r.id);
    setForm(toRiwayatForm(r));
    setFeedback(null);
    setFormOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    start(async () => {
      const res = await saveRiwayat(materialId, editingId, form);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(emptyRiwayatForm());
      setFeedback({ type: "ok", text: editingId ? "Riwayat diperbarui." : "Riwayat ditambahkan." });
    });
  }

  function handleDelete(r: MaterialHistoryItem) {
    const label = [r.tipe, r.proyek || r.ro_no || formatTanggalRiwayat(r.tanggal, r.tanggal_presisi)]
      .filter(Boolean)
      .join(" · ");
    if (!window.confirm(`Hapus riwayat "${label}"?`)) return;
    setFeedback(null);
    start(async () => {
      const res = await deleteRiwayat(r.id);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "ok", text: "Riwayat dihapus." });
      }
    });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title mb-0 tabular-nums">Riwayat test print &amp; pemakaian ({rows.length})</h2>
        {canAdd && !formOpen && (
          <button type="button" onClick={openAdd} className="btn-primary">
            + Tambah riwayat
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

      {formOpen && (
        <form onSubmit={handleSubmit} className="card space-y-4 p-4">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
            <h3 className="text-sm font-bold">{editingId ? "Edit riwayat" : "Tambah riwayat baru"}</h3>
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
              <label className="label" htmlFor="riw-tanggal">
                Tanggal (YYYY-MM-DD atau YYYY-MM)
              </label>
              <input
                id="riw-tanggal"
                name="tanggal"
                type="text"
                autoComplete="off"
                spellCheck={false}
                className="input tabular-nums"
                placeholder="2026-11-18 atau 2026-07…"
                value={form.tanggal}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, tanggal: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="riw-tipe">
                Tipe
              </label>
              <select
                id="riw-tipe"
                name="tipe"
                className="input"
                value={form.tipe}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, tipe: e.target.value as RiwayatTipe }))}
              >
                {RIWAYAT_TIPE.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="riw-hasil">
                Hasil
              </label>
              <select
                id="riw-hasil"
                name="hasil"
                className="input"
                value={form.hasil}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, hasil: e.target.value as RiwayatHasil }))}
              >
                {RIWAYAT_HASIL.map((h) => (
                  <option key={h} value={h}>
                    {RIWAYAT_HASIL_LABEL[h]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="riw-ro">
                No. RO
              </label>
              <input
                id="riw-ro"
                name="roNo"
                type="text"
                autoComplete="off"
                spellCheck={false}
                className="input tabular-nums"
                placeholder="RO/KMP-ES/2607-001…"
                value={form.roNo}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, roNo: e.target.value }))}
              />
              <p className="mt-1 text-xs text-muted">Otomatis menautkan ke project bila cocok.</p>
            </div>

            <div>
              <label className="label" htmlFor="riw-proyek">
                Proyek
              </label>
              <input
                id="riw-proyek"
                name="proyek"
                type="text"
                autoComplete="off"
                className="input"
                placeholder="Nama proyek / klien…"
                value={form.proyek}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, proyek: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="riw-varian">
                Varian
              </label>
              <input
                id="riw-varian"
                name="varian"
                type="text"
                autoComplete="off"
                className="input"
                placeholder="Contoh: M70 + Emboss…"
                value={form.varian}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, varian: e.target.value }))}
              />
            </div>

            <div>
              <label className="label" htmlFor="riw-ukuran">
                Ukuran
              </label>
              <input
                id="riw-ukuran"
                name="ukuran"
                type="text"
                autoComplete="off"
                className="input"
                placeholder="Contoh: 300 × 280 cm…"
                value={form.ukuran}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, ukuran: e.target.value }))}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="label" htmlFor="riw-catatan">
                Catatan <span className="text-xs">(internal)</span>
              </label>
              <input
                id="riw-catatan"
                name="catatan"
                type="text"
                autoComplete="off"
                className="input"
                placeholder="Catatan warna, tinta, profil, atau keputusan…"
                value={form.catatan}
                disabled={pending}
                onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))}
              />
            </div>
          </div>

          <label className="check-row rounded-lg border border-line px-3 py-2">
            <input
              type="checkbox"
              checked={form.perluCek}
              disabled={pending}
              onChange={(e) => setForm((f) => ({ ...f, perluCek: e.target.checked }))}
            />
            <span>Perlu cek ulang</span>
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
              {pending ? "Menyimpan…" : editingId ? "Simpan perubahan" : "Simpan riwayat"}
            </button>
          </div>
        </form>
      )}

      {rows.length === 0 ? (
        <p className="card p-6 text-center text-sm text-muted">Belum ada riwayat test print atau pemakaian.</p>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((r) => (
              <div key={r.id} className="card space-y-2 p-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold">
                      {r.tipe}
                      <span className="ml-2 font-normal text-muted tabular-nums">
                        {formatTanggalRiwayat(r.tanggal, r.tanggal_presisi)}
                      </span>
                    </div>
                    {(r.proyek || r.ro_no) && (
                      <div className="mt-0.5 text-xs text-muted">
                        {r.ro_no && <span className="font-bold text-ink tabular-nums">{r.ro_no}</span>}
                        {r.ro_no && r.proyek && " · "}
                        {r.proyek}
                      </div>
                    )}
                  </div>
                  <RiwayatHasilBadge hasil={r.hasil} />
                </div>

                {r.project && (
                  <div className="text-xs">
                    Project:{" "}
                    <Link href={`/projects/${r.project.id}`} className="link font-bold">
                      {r.project.name}
                    </Link>
                  </div>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  {r.varian && <span>Varian: {r.varian}</span>}
                  {r.ukuran && <span className="tabular-nums">Ukuran: {r.ukuran}</span>}
                </div>

                {r.perlu_cek && (
                  <div>
                    <span className="badge border-pending/40 bg-pending/10 font-bold text-pending-ink">
                      Perlu cek
                    </span>
                  </div>
                )}

                {r.catatan && <p className="text-xs text-muted">{r.catatan}</p>}

                {canEditRow(r) && (
                  <div className="flex flex-wrap gap-2 border-t border-line pt-2">
                    <button type="button" disabled={pending} onClick={() => openEdit(r)} className="btn-ghost">
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => handleDelete(r)}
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
                  <th className="px-3 py-2.5">Tanggal</th>
                  <th className="px-3 py-2.5">Tipe</th>
                  <th className="px-3 py-2.5">RO &amp; Proyek</th>
                  <th className="px-3 py-2.5">Varian &amp; Ukuran</th>
                  <th className="px-3 py-2.5">Hasil</th>
                  <th className="px-3 py-2.5">Catatan</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                      {formatTanggalRiwayat(r.tanggal, r.tanggal_presisi)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-bold">{r.tipe}</td>
                    <td className="px-3 py-3">
                      {r.ro_no && <div className="font-bold tabular-nums">{r.ro_no}</div>}
                      {r.project && (
                        <div>
                          <Link href={`/projects/${r.project.id}`} className="link text-xs font-bold">
                            {r.project.name}
                          </Link>
                        </div>
                      )}
                      {r.proyek && <div className="text-xs text-muted">{r.proyek}</div>}
                      {!r.ro_no && !r.project && !r.proyek && <span className="text-muted">—</span>}
                    </td>
                    <td className="px-3 py-3">
                      {r.varian && <div>{r.varian}</div>}
                      {r.ukuran && <div className="text-xs text-muted tabular-nums">{r.ukuran}</div>}
                      {!r.varian && !r.ukuran && <span className="text-muted">—</span>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <RiwayatHasilBadge hasil={r.hasil} />
                        {r.perlu_cek && (
                          <span className="badge border-pending/40 bg-pending/10 font-bold text-pending-ink">
                            Perlu cek
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {r.catatan || "—"}
                      {r.author?.full_name && (
                        <div className="mt-1 text-[11px] text-muted/80">oleh {r.author.full_name}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {canEditRow(r) ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => openEdit(r)}
                            className="btn-ghost min-h-9 px-2.5 text-xs"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleDelete(r)}
                            className="btn-ghost min-h-9 px-2.5 text-xs text-red-700"
                          >
                            Hapus
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
