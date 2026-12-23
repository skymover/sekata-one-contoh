"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { discardKatalogUpload, saveMaterial, setMaterialPhoto } from "@/actions/katalog";
import { CameraIcon, XIcon } from "@/components/icons";
import { prepareImage } from "@/lib/image";
import {
  CEK_FIELDS,
  CEK_LABEL,
  JENIS_MATERIAL,
  isValidSlug,
  katalogPhotoPaths,
  suggestSlug,
  type CekField,
  type MaterialForm,
} from "@/lib/katalog";
import { createClient } from "@/lib/supabase/client";

export function KatalogMaterialForm({
  initialMaterialId,
  initialForm,
  initialPhotoUrl,
}: {
  initialMaterialId: string | null;
  initialForm: MaterialForm;
  initialPhotoUrl: string | null;
}) {
  const router = useRouter();
  const [materialId, setMaterialId] = useState<string | null>(initialMaterialId);
  const isEdit = materialId !== null;

  const [slug, setSlug] = useState(initialForm.slug);
  const [slugManual, setSlugManual] = useState(Boolean(initialMaterialId || initialForm.slug));
  const [kode, setKode] = useState(initialForm.kode);
  const [nama, setNama] = useState(initialForm.nama);
  const [jenis, setJenis] = useState(initialForm.jenis);
  const [finish, setFinish] = useState(initialForm.finish);
  const [lebar, setLebar] = useState(initialForm.lebar);
  const [cocok, setCocok] = useState(initialForm.cocok);
  const [catatan, setCatatan] = useState(initialForm.catatan);
  const [catatanInternal, setCatatanInternal] = useState(initialForm.catatanInternal);
  const [itemAccurate, setItemAccurate] = useState(initialForm.itemAccurate);
  const [cek, setCek] = useState<CekField[]>(initialForm.cek);
  const [urut, setUrut] = useState(initialForm.urut);
  const [aktif, setAktif] = useState(initialForm.aktif);

  const [fotoPath, setFotoPath] = useState<string | null>(initialForm.fotoPath);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(initialPhotoUrl);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [statusText, setStatusText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function markDirty() {
    setDirty(true);
    setFeedback(null);
  }

  function toggleCek(field: CekField) {
    markDirty();
    setCek((prev) => (prev.includes(field) ? prev.filter((c) => c !== field) : [...prev, field]));
  }

  function handleFileChange(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    markDirty();
    setRemoveExistingPhoto(false);
    setPendingFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function clearSelectedFile() {
    markDirty();
    setPendingFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function uploadPhoto(targetSlug: string, file: File): Promise<{ path: string; photoId: string }> {
    setStatusText("Mengecilkan foto…");
    const img = await prepareImage(file);

    setStatusText("Mengunggah foto…");
    const photoId = crypto.randomUUID();
    const { path, thumbPath } = katalogPhotoPaths(targetSlug, photoId);
    const supabase = createClient();
    const opts = { contentType: "image/jpeg", upsert: false };
    const [a, b] = await Promise.all([
      supabase.storage.from("photos").upload(path, img.full, opts),
      supabase.storage.from("photos").upload(thumbPath, img.thumb, opts),
    ]);
    if (a.error || b.error) {
      await discardKatalogUpload(targetSlug, photoId).catch(() => {});
      throw new Error((a.error ?? b.error)!.message);
    }
    return { path, photoId };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    const cleanSlug = slug.trim();
    if (!isEdit && !isValidSlug(cleanSlug)) {
      setFeedback({
        type: "error",
        text: "Slug tidak valid. Gunakan huruf kecil, angka, dan `-` (jangan `baru`, `harga`, atau `link`).",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    setStatusText("Menyimpan…");

    const basePayload: MaterialForm = {
      slug: cleanSlug,
      kode,
      nama,
      jenis,
      finish,
      lebar,
      cocok,
      catatan,
      catatanInternal,
      itemAccurate,
      cek,
      urut,
      aktif,
      fotoPath: removeExistingPhoto ? null : fotoPath,
    };

    try {
      if (materialId === null) {
        const res = await saveMaterial(null, { ...basePayload, fotoPath: null });
        if (res.error || !res.id || !res.slug) {
          setFeedback({ type: "error", text: res.error ?? "Gagal menyimpan material." });
          return;
        }

        setMaterialId(res.id);
        setSlug(res.slug);
        window.history.replaceState(null, "", `/katalog/${res.slug}/edit`);

        if (pendingFile) {
          const uploaded = await uploadPhoto(res.slug, pendingFile);
          setStatusText("Menyimpan foto…");
          const photoRes = await setMaterialPhoto(res.id, uploaded.path);
          if (photoRes.error) {
            await discardKatalogUpload(res.slug, uploaded.photoId).catch(() => {});
            setFeedback({
              type: "error",
              text: `Material tersimpan, tetapi foto gagal didaftarkan: ${photoRes.error}`,
            });
            return;
          }
          setFotoPath(uploaded.path);
          setPendingFile(null);
          setPreviewUrl(null);
        }

        setDirty(false);
        router.push(`/katalog/${res.slug}`);
        router.refresh();
        return;
      }

      let nextFotoPath = removeExistingPhoto ? null : fotoPath;
      let uploadedPhoto: { path: string; photoId: string } | null = null;
      if (pendingFile) {
        uploadedPhoto = await uploadPhoto(cleanSlug, pendingFile);
        nextFotoPath = uploadedPhoto.path;
      }

      setStatusText("Menyimpan…");
      const res = await saveMaterial(materialId, { ...basePayload, fotoPath: nextFotoPath });
      if (res.error || !res.slug) {
        if (uploadedPhoto) {
          await discardKatalogUpload(cleanSlug, uploadedPhoto.photoId).catch(() => {});
        }
        setFeedback({ type: "error", text: res.error ?? "Gagal menyimpan perubahan." });
        return;
      }

      setFotoPath(nextFotoPath);
      setPendingFile(null);
      setPreviewUrl(null);
      setRemoveExistingPhoto(false);
      setDirty(false);
      router.push(`/katalog/${res.slug}`);
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan.",
      });
    } finally {
      setSaving(false);
      setStatusText(null);
    }
  }

  const displayedPhoto = previewUrl ?? (!removeExistingPhoto ? existingPhotoUrl : null);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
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

      <section className="card space-y-4 p-4">
        <h2 className="eyebrow">Identitas material</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="mat-kode">
              Kode material *
            </label>
            <input
              id="mat-kode"
              name="kode"
              type="text"
              required
              autoComplete="off"
              spellCheck={false}
              className="input tabular-nums"
              placeholder="Contoh: M03 atau XQ-4097…"
              value={kode}
              onChange={(e) => {
                const v = e.target.value;
                markDirty();
                setKode(v);
                if (!isEdit && !slugManual) {
                  setSlug(suggestSlug(v));
                }
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="mat-slug">
              Slug URL {isEdit ? "(tetap)" : "*"}
            </label>
            <input
              id="mat-slug"
              name="slug"
              type="text"
              required
              disabled={isEdit}
              autoComplete="off"
              spellCheck={false}
              className="input font-mono text-sm"
              placeholder="m03…"
              value={slug}
              onChange={(e) => {
                markDirty();
                setSlugManual(true);
                setSlug(e.target.value.toLowerCase());
              }}
            />
            <p className="mt-1 text-xs text-muted">
              {isEdit
                ? "Slug tidak dapat diubah setelah material dibuat."
                : "Huruf kecil, angka, dan tanda hubung (-). Otomatis mengikuti kode."}
            </p>
          </div>

          <div className="md:col-span-2">
            <label className="label" htmlFor="mat-nama">
              Nama material
            </label>
            <input
              id="mat-nama"
              name="nama"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Contoh: Vinyl Matte Emboss…"
              value={nama}
              onChange={(e) => {
                markDirty();
                setNama(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="mat-jenis">
              Jenis
            </label>
            <select
              id="mat-jenis"
              name="jenis"
              className="input"
              value={jenis}
              onChange={(e) => {
                markDirty();
                setJenis(e.target.value);
              }}
            >
              <option value="">— Belum dipilih —</option>
              {JENIS_MATERIAL.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="mat-finish">
              Finish
            </label>
            <input
              id="mat-finish"
              name="finish"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Matte, tekstur halus, doff…"
              value={finish}
              onChange={(e) => {
                markDirty();
                setFinish(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="mat-lebar">
              Lebar
            </label>
            <input
              id="mat-lebar"
              name="lebar"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Contoh: 137 cm / 106 cm…"
              value={lebar}
              onChange={(e) => {
                markDirty();
                setLebar(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="mat-cocok">
              Cocok untuk
            </label>
            <input
              id="mat-cocok"
              name="cocok"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Dinding ruang tamu, panel, komersial…"
              value={cocok}
              onChange={(e) => {
                markDirty();
                setCocok(e.target.value);
              }}
            />
          </div>
        </div>
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="eyebrow">Foto material</h2>
        {displayedPhoto ? (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-lg border border-line bg-bg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={displayedPhoto}
                alt={nama || kode || "Pratinjau foto material"}
                width={640}
                height={480}
                className="max-h-72 w-full object-contain"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-ghost"
              >
                <CameraIcon width={18} height={18} />
                Ganti foto
              </button>
              {pendingFile ? (
                <button type="button" onClick={clearSelectedFile} className="btn-ghost text-red-700">
                  <XIcon width={16} height={16} />
                  Batal pilih foto
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    markDirty();
                    setRemoveExistingPhoto(true);
                    setExistingPhotoUrl(null);
                  }}
                  className="btn-ghost text-red-700"
                >
                  <XIcon width={16} height={16} />
                  Hapus foto
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line bg-bg p-5">
            <p className="text-sm text-muted">Belum ada foto material (satu foto per material).</p>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-ghost">
              <CameraIcon width={18} height={18} />
              Pilih foto…
            </button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Unggah foto material"
          onChange={(e) => handleFileChange(e.target.files)}
        />
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="eyebrow">Catatan &amp; keterangan internal</h2>
        <div>
          <label className="label" htmlFor="mat-catatan">
            Catatan <span className="font-bold text-ink">(TAMPIL KE KLIEN)</span>
          </label>
          <textarea
            id="mat-catatan"
            name="catatan"
            rows={3}
            className="input"
            placeholder="Keterangan yang aman dilihat klien di link katalog…"
            value={catatan}
            onChange={(e) => {
              markDirty();
              setCatatan(e.target.value);
            }}
          />
          <p className="mt-1 text-xs text-muted">
            Teks di kolom ini ikut tampil di halaman link klien publik (`/k/…`).
          </p>
        </div>

        <div>
          <label className="label" htmlFor="mat-catatan-internal">
            Catatan internal <span className="text-xs">(internal — tidak tampil ke klien)</span>
          </label>
          <textarea
            id="mat-catatan-internal"
            name="catatanInternal"
            rows={3}
            className="input"
            placeholder="Catatan teknis, kendala cetak, catatan tim…"
            value={catatanInternal}
            onChange={(e) => {
              markDirty();
              setCatatanInternal(e.target.value);
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="mat-accurate">
              Item Accurate <span className="text-xs">(internal)</span>
            </label>
            <input
              id="mat-accurate"
              name="itemAccurate"
              type="text"
              autoComplete="off"
              spellCheck={false}
              className="input"
              placeholder="Nama / kode item di Accurate…"
              value={itemAccurate}
              onChange={(e) => {
                markDirty();
                setItemAccurate(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="mat-urut">
              Urutan tampil
            </label>
            <input
              id="mat-urut"
              name="urut"
              type="number"
              inputMode="numeric"
              className="input tabular-nums"
              value={urut}
              onChange={(e) => {
                markDirty();
                setUrut(e.target.value);
              }}
            />
          </div>
        </div>
      </section>

      <section className="card space-y-4 p-4">
        <div>
          <h2 className="eyebrow">Tanda perlu dicek</h2>
          <p className="mt-1 text-xs text-muted">Centang field yang datanya masih perlu diverifikasi.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CEK_FIELDS.map((field) => {
            const checked = cek.includes(field);
            return (
              <label
                key={field}
                className={`check-row rounded-lg border px-3 py-1.5 transition-colors duration-150 ease-out ${
                  checked ? "border-charcoal bg-bg font-bold" : "border-line hover:bg-bg"
                }`}
              >
                <input type="checkbox" checked={checked} onChange={() => toggleCek(field)} />
                <span>{CEK_LABEL[field]}</span>
              </label>
            );
          })}
        </div>

        <label className="check-row rounded-lg border border-line px-3 py-2">
          <input
            type="checkbox"
            checked={aktif}
            onChange={(e) => {
              markDirty();
              setAktif(e.target.checked);
            }}
          />
          <span>Material aktif (tampil di katalog &amp; link klien)</span>
        </label>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => router.push(isEdit ? `/katalog/${slug}` : "/katalog")}
          disabled={saving}
          className="btn-ghost"
        >
          Batal
        </button>
        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? (statusText ?? "Menyimpan…") : isEdit ? "Simpan perubahan" : "Simpan material"}
        </button>
      </div>
    </form>
  );
}
