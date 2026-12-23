"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { deleteSurveyPhoto, discardSurveyUpload, registerSurveyPhoto, saveSurvey } from "@/actions/surveys";
import { CameraIcon, ImageIcon, PinIcon, XIcon } from "@/components/icons";
import { FIX_ERROR_TEXT, getFix } from "@/lib/geo";
import { prepareImage } from "@/lib/image";
import { SPARE_ATURAN } from "@/lib/bidang";
import { createClient } from "@/lib/supabase/client";
import {
  AKSES_LIFT,
  KONDISI,
  MAX_BIDANG,
  emptyBidang,
  formatM2,
  pratinjauBidang,
  pratinjauTotal,
  surveyPhotoPaths,
  tinggi3mSetelahUbah,
  ukuranInvalid,
  type BidangForm,
  type Kondisi,
  type SurveyForm as SurveyFormData,
  type SurveyStatus,
} from "@/lib/survey";
import type { SurveyPhotoView } from "@/lib/types";

type BidangItem = BidangForm & { _key: string };

type UploadItem = {
  key: string;
  name: string;
  status: "proses" | "upload" | "simpan" | "gagal";
  message?: string;
};

const UPLOAD_TEXT: Record<UploadItem["status"], string> = {
  proses: "Mengecilkan foto…",
  upload: "Mengunggah…",
  simpan: "Menyimpan…",
  gagal: "Gagal",
};

export function SurveyForm({
  initialSurveyId,
  initialForm,
  initialStatus,
  initialPhotos = {},
  currentUserId,
  canReview,
  isSpvResetWarning = false,
}: {
  initialSurveyId: string | null;
  initialForm: SurveyFormData;
  initialStatus?: SurveyStatus;
  initialPhotos?: Record<string, SurveyPhotoView[]>;
  currentUserId: string;
  canReview: boolean;
  isSpvResetWarning?: boolean;
}) {
  const [surveyId, setSurveyId] = useState<string | null>(initialSurveyId);
  const [status, setStatus] = useState<SurveyStatus>(initialStatus ?? "baru");

  const [tanggal, setTanggal] = useState(initialForm.tanggal);
  const [proyek, setProyek] = useState(initialForm.proyek);
  const [spvNama, setSpvNama] = useState(initialForm.spvNama);
  const [consultant, setConsultant] = useState(initialForm.consultant);
  const [lokasi, setLokasi] = useState(initialForm.lokasi);
  const [aksesLantai, setAksesLantai] = useState(initialForm.aksesLantai);
  const [aksesLift, setAksesLift] = useState(initialForm.aksesLift);
  const [jamKerja, setJamKerja] = useState(initialForm.jamKerja);
  const [catatanUmum, setCatatanUmum] = useState(initialForm.catatanUmum);

  const [bidang, setBidang] = useState<BidangItem[]>(() =>
    (initialForm.bidang.length ? initialForm.bidang : [emptyBidang()]).map((b) => ({
      ...b,
      _key: b.id ?? crypto.randomUUID(),
    })),
  );

  const [photosByBidang, setPhotosByBidang] = useState<Record<string, SurveyPhotoView[]>>(initialPhotos);
  const [uploadsByBidang, setUploadsByBidang] = useState<Record<string, UploadItem[]>>({});
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const cameraInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const [lokasiGps, setLokasiGps] = useState<{ busy: boolean; note?: string }>({ busy: false });

  /** Tombol "Lokasi saya": tambahkan link Google Maps titik HP sekarang ke kolom Lokasi. */
  async function pakaiLokasiSaya() {
    setLokasiGps({ busy: true });
    const r = await getFix();
    if (!("fix" in r)) {
      setLokasiGps({ busy: false, note: `Gagal: ${FIX_ERROR_TEXT[r.error]}.` });
      return;
    }
    const link = `https://maps.google.com/?q=${r.fix.lat},${r.fix.lng}`;
    markDirty();
    setLokasi((cur) => (cur.trim() ? `${cur.trim()} · ${link}` : link));
    setLokasiGps({ busy: false, note: `Titik HP ditambahkan (±${r.fix.accuracy} m).` });
  }

  const activeUploads = useMemo(
    () => Object.values(uploadsByBidang).flat().filter((u) => u.status !== "gagal").length,
    [uploadsByBidang],
  );

  useEffect(() => {
    if (!dirty && activeUploads === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, activeUploads]);

  const totalPreview = useMemo(() => pratinjauTotal(bidang), [bidang]);
  const tinggi3mCount = useMemo(() => bidang.filter((b) => b.tinggiLebih3m).length, [bidang]);

  function markDirty() {
    setDirty(true);
    setFeedback(null);
  }

  function updateBidang(key: string, patch: Partial<BidangForm>) {
    markDirty();
    setBidang((list) => list.map((b) => (b._key === key ? { ...b, ...patch } : b)));
  }

  function toggleKondisi(key: string, k: Kondisi) {
    markDirty();
    setBidang((list) =>
      list.map((b) => {
        if (b._key !== key) return b;
        const has = b.kondisi.includes(k);
        const next = has ? b.kondisi.filter((x) => x !== k) : [...b.kondisi, k];
        return { ...b, kondisi: next };
      }),
    );
  }

  function moveBidang(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= bidang.length) return;
    markDirty();
    setBidang((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  function removeBidang(index: number) {
    const b = bidang[index];
    const photoCount = b.id ? (photosByBidang[b.id]?.length ?? 0) : 0;
    const hasData = Boolean(b.nama.trim() || b.lebar.trim() || b.tinggi.trim() || b.catatan.trim() || photoCount > 0);
    if (hasData) {
      const msg =
        photoCount > 0
          ? `Hapus bidang "${b.nama.trim() || `Bidang ${index + 1}`}" beserta ${photoCount} fotonya? Perubahan berlaku setelah disimpan.`
          : `Hapus "${b.nama.trim() || `Bidang ${index + 1}`}"?`;
      if (!window.confirm(msg)) return;
    }
    markDirty();
    setBidang((list) => list.filter((_, i) => i !== index));
  }

  function addBidang() {
    if (bidang.length >= MAX_BIDANG) return;
    markDirty();
    setBidang((list) => [...list, { ...emptyBidang(), _key: crypto.randomUUID() }]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);

    const payload: SurveyFormData = {
      tanggal,
      spvNama,
      proyek,
      consultant,
      lokasi,
      aksesLantai,
      aksesLift,
      jamKerja,
      catatanUmum,
      bidang: bidang.map((b) => ({
        id: b.id,
        nama: b.nama,
        lebar: b.lebar,
        tinggi: b.tinggi,
        sisi: b.sisi,
        kondisi: b.kondisi,
        kondisiLain: b.kondisiLain,
        tinggiLebih3m: b.tinggiLebih3m,
        catatan: b.catatan,
      })),
    };

    const wasNew = surveyId === null;
    const res = await saveSurvey(surveyId, payload);
    setSaving(false);

    if (res.error || !res.id || !res.bidangIds) {
      setFeedback({ type: "error", text: res.error ?? "Gagal menyimpan survey." });
      return;
    }

    setSurveyId(res.id);
    if (res.status) setStatus(res.status);
    setBidang((list) => list.map((b, i) => ({ ...b, id: res.bidangIds![i] ?? b.id })));
    setDirty(false);

    if (wasNew) {
      window.history.replaceState(null, "", `/survey/${res.id}/edit`);
      setFeedback({
        type: "ok",
        text: "Survey tersimpan. Sekarang kamu bisa mengunggah foto per bidang atau melihat detail.",
      });
    } else {
      setFeedback({ type: "ok", text: "Perubahan survey tersimpan." });
    }
  }

  function setUploadItem(bidangId: string, itemKey: string, patch: Partial<UploadItem>) {
    setUploadsByBidang((prev) => ({
      ...prev,
      [bidangId]: (prev[bidangId] ?? []).map((u) => (u.key === itemKey ? { ...u, ...patch } : u)),
    }));
  }

  function removeUploadItem(bidangId: string, itemKey: string) {
    setUploadsByBidang((prev) => ({
      ...prev,
      [bidangId]: (prev[bidangId] ?? []).filter((u) => u.key !== itemKey),
    }));
  }

  async function uploadPhotoForBidang(bidangId: string, file: File, itemKey: string) {
    if (!surveyId) return;
    const supabase = createClient();
    const photoId = crypto.randomUUID();
    const { path, thumbPath } = surveyPhotoPaths(surveyId, photoId);
    let unregistered = false;
    try {
      setUploadItem(bidangId, itemKey, { status: "proses" });
      const img = await prepareImage(file);

      setUploadItem(bidangId, itemKey, { status: "upload" });
      const opts = { contentType: "image/jpeg", upsert: false };
      unregistered = true;
      const [a, b] = await Promise.all([
        supabase.storage.from("photos").upload(path, img.full, opts),
        supabase.storage.from("photos").upload(thumbPath, img.thumb, opts),
      ]);
      if (a.error || b.error) throw new Error((a.error ?? b.error)!.message);

      setUploadItem(bidangId, itemKey, { status: "simpan" });
      const res = await registerSurveyPhoto({
        id: photoId,
        surveyId,
        bidangId,
        path,
        thumbPath,
        width: img.width,
        height: img.height,
      });
      unregistered = false;
      if (res.error || !res.photo) throw new Error(res.error ?? "Gagal mendaftarkan foto.");

      removeUploadItem(bidangId, itemKey);
      setPhotosByBidang((prev) => ({
        ...prev,
        [bidangId]: [...(prev[bidangId] ?? []), res.photo!],
      }));
    } catch (err) {
      if (unregistered) discardSurveyUpload(surveyId, photoId).catch(() => {});
      setUploadItem(bidangId, itemKey, {
        status: "gagal",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async function handleFilesSelected(bidangId: string, files: FileList | null) {
    if (!files || !surveyId) return;
    const valid = [...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (valid.length === 0) return;

    const queued: { file: File; item: UploadItem }[] = valid.map((file) => ({
      file,
      item: { key: crypto.randomUUID(), name: file.name, status: "proses" },
    }));
    setUploadsByBidang((prev) => ({
      ...prev,
      [bidangId]: [...(prev[bidangId] ?? []), ...queued.map((q) => q.item)],
    }));

    const queue = [...queued];
    const workers = [0, 1].map(async () => {
      while (queue.length > 0) {
        const next = queue.shift()!;
        await uploadPhotoForBidang(bidangId, next.file, next.item.key);
      }
    });
    await Promise.all(workers);
  }

  async function handleDeletePhoto(bidangId: string, photoId: string) {
    if (!window.confirm("Hapus foto ini?")) return;
    setDeletingPhotoId(photoId);
    const res = await deleteSurveyPhoto(photoId);
    setDeletingPhotoId(null);
    if (res.error) {
      setFeedback({ type: "error", text: res.error });
      return;
    }
    setPhotosByBidang((prev) => ({
      ...prev,
      [bidangId]: (prev[bidangId] ?? []).filter((p) => p.id !== photoId),
    }));
  }

  return (
    <form onSubmit={handleSave} className="space-y-8">
      {(isSpvResetWarning || (status === "dibaca" && !canReview)) && (
        <div className="rounded-lg border border-pending/40 bg-pending/10 px-4 py-3 text-sm text-ink">
          Survey ini berstatus <b>Dibaca</b>. Jika kamu menyimpan perubahan, status otomatis kembali menjadi{" "}
          <b>Baru</b> supaya dicek ulang oleh tim sales.
        </div>
      )}

      <section className="card space-y-4 p-4">
        <h2 className="eyebrow">Info survey</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="survey-proyek">
              Proyek *
            </label>
            <input
              id="survey-proyek"
              name="proyek"
              type="text"
              required
              autoComplete="off"
              className="input"
              placeholder="Contoh: Rumah Bpk Bramasta – BSD…"
              value={proyek}
              onChange={(e) => {
                markDirty();
                setProyek(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="survey-tanggal">
              Tanggal survey
            </label>
            <input
              id="survey-tanggal"
              name="tanggal"
              type="date"
              required
              className="input"
              value={tanggal}
              onChange={(e) => {
                markDirty();
                setTanggal(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="survey-spv">
              Nama SPV
            </label>
            <input
              id="survey-spv"
              name="spvNama"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Nama SPV lapangan…"
              value={spvNama}
              onChange={(e) => {
                markDirty();
                setSpvNama(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="survey-consultant">
              Consultant / desainer
            </label>
            <input
              id="survey-consultant"
              name="consultant"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Opsional…"
              value={consultant}
              onChange={(e) => {
                markDirty();
                setConsultant(e.target.value);
              }}
            />
          </div>

          <div className="md:col-span-2">
            <div className="flex items-end justify-between gap-2">
              <label className="label" htmlFor="survey-lokasi">
                Lokasi / alamat
              </label>
              <button
                type="button"
                className="link tap -my-2 mb-0.5 inline-flex items-center gap-1 text-sm"
                onClick={() => void pakaiLokasiSaya()}
                disabled={lokasiGps.busy}
              >
                <PinIcon width={16} height={16} />
                {lokasiGps.busy ? "Mencari lokasi…" : "Lokasi saya"}
              </button>
            </div>
            <input
              id="survey-lokasi"
              name="lokasi"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Cluster, jalan, atau kota…"
              value={lokasi}
              onChange={(e) => {
                markDirty();
                setLokasi(e.target.value);
              }}
            />
            {lokasiGps.note && (
              <p className="mt-1 text-xs text-muted" aria-live="polite">
                {lokasiGps.note}
              </p>
            )}
          </div>

          <div>
            <label className="label" htmlFor="survey-lantai">
              Akses lantai
            </label>
            <input
              id="survey-lantai"
              name="aksesLantai"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Mis. Lantai 2, ruang tamu…"
              value={aksesLantai}
              onChange={(e) => {
                markDirty();
                setAksesLantai(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="survey-lift">
              Akses lift
            </label>
            <select
              id="survey-lift"
              name="aksesLift"
              className="input"
              value={aksesLift}
              onChange={(e) => {
                markDirty();
                setAksesLift(e.target.value);
              }}
            >
              <option value="">Belum dicek</option>
              {AKSES_LIFT.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="label" htmlFor="survey-jam">
              Jam kerja lokasi
            </label>
            <input
              id="survey-jam"
              name="jamKerja"
              type="text"
              autoComplete="off"
              className="input"
              placeholder="Mis. Senin–Sabtu 09.00–17.00…"
              value={jamKerja}
              onChange={(e) => {
                markDirty();
                setJamKerja(e.target.value);
              }}
            />
          </div>

          <div className="md:col-span-2">
            <label className="label" htmlFor="survey-catatan">
              Catatan umum
            </label>
            <textarea
              id="survey-catatan"
              name="catatanUmum"
              rows={3}
              className="input"
              placeholder="Izin gedung, parkir, akses material, dll.…"
              value={catatanUmum}
              onChange={(e) => {
                markDirty();
                setCatatanUmum(e.target.value);
              }}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="section-title mb-1">Bidang ({bidang.length})</h2>
            <p className="text-xs text-muted">{SPARE_ATURAN}</p>
          </div>
          <div className="text-right tabular-nums">
            <div className="eyebrow">Pratinjau total</div>
            <div className="text-xl font-bold">{formatM2(totalPreview)} m²</div>
          </div>
        </div>

        <div className="space-y-4">
          {bidang.map((b, i) => {
            const p = pratinjauBidang(b);
            const lebarErr = ukuranInvalid(b.lebar);
            const tinggiErr = ukuranInvalid(b.tinggi);
            const savedBidangId = b.id;
            const savedPhotos = savedBidangId ? (photosByBidang[savedBidangId] ?? []) : [];
            const queueItems = savedBidangId ? (uploadsByBidang[savedBidangId] ?? []) : [];

            return (
              <div key={b._key} className="card space-y-4 p-4">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-bold tabular-nums">Bidang {i + 1}</span>
                    {!savedBidangId && (
                      <span className="badge border-line bg-bg text-muted">Belum disimpan</span>
                    )}
                    {p.spareKurang && (
                      <span className="badge border-pending/40 bg-pending/10 font-bold text-pending-ink">
                        Spare &lt; 6 cm
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => moveBidang(i, -1)}
                      aria-label={`Naikkan urutan bidang ${i + 1}`}
                      className="btn-ghost min-h-11 min-w-11 px-2.5"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === bidang.length - 1}
                      onClick={() => moveBidang(i, 1)}
                      aria-label={`Turunkan urutan bidang ${i + 1}`}
                      className="btn-ghost min-h-11 min-w-11 px-2.5"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBidang(i)}
                      aria-label={`Hapus bidang ${i + 1}`}
                      className="btn-ghost min-h-11 min-w-11 px-2.5 text-red-700 hover:bg-red-50"
                    >
                      <XIcon width={16} height={16} />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor={`b-nama-${b._key}`}>
                    Nama bidang / ruangan
                  </label>
                  <input
                    id={`b-nama-${b._key}`}
                    type="text"
                    autoComplete="off"
                    className="input"
                    placeholder={`Bidang ${i + 1} (mis. Dinding TV)…`}
                    value={b.nama}
                    onChange={(e) => updateBidang(b._key, { nama: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="label" htmlFor={`b-lebar-${b._key}`}>
                      Lebar (cm)
                    </label>
                    <input
                      id={`b-lebar-${b._key}`}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      className={`input tabular-nums ${lebarErr ? "border-red-500" : ""}`}
                      placeholder="412…"
                      value={b.lebar}
                      onChange={(e) => updateBidang(b._key, { lebar: e.target.value })}
                    />
                    {lebarErr && <p className="mt-1 text-xs text-red-700">Angka cm tidak valid.</p>}
                  </div>

                  <div>
                    <label className="label" htmlFor={`b-tinggi-${b._key}`}>
                      Tinggi (cm)
                    </label>
                    <input
                      id={`b-tinggi-${b._key}`}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      className={`input tabular-nums ${tinggiErr ? "border-red-500" : ""}`}
                      placeholder="285…"
                      value={b.tinggi}
                      onChange={(e) =>
                        updateBidang(b._key, {
                          tinggi: e.target.value,
                          tinggiLebih3m: tinggi3mSetelahUbah(b.tinggi, e.target.value, b.tinggiLebih3m),
                        })
                      }
                    />
                    {tinggiErr && <p className="mt-1 text-xs text-red-700">Angka cm tidak valid.</p>}
                  </div>

                  <div className="col-span-2 flex flex-col justify-between gap-2 sm:col-span-1">
                    <div>
                      <label className="label" htmlFor={`b-sisi-${b._key}`}>
                        Jumlah sisi (1–99)
                      </label>
                      <input
                        id={`b-sisi-${b._key}`}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        className="input tabular-nums"
                        placeholder="1…"
                        value={b.sisi}
                        onChange={(e) => updateBidang(b._key, { sisi: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <label className="check-row rounded-lg border border-line px-3 py-2">
                  <input
                    type="checkbox"
                    checked={b.tinggiLebih3m}
                    onChange={(e) => updateBidang(b._key, { tinggiLebih3m: e.target.checked })}
                  />
                  <span>Tinggi &gt; 3 m (instalasi bidang tinggi)</span>
                </label>

                <div className="rounded-lg border border-line bg-bg px-3 py-2.5 text-sm tabular-nums">
                  {p.ok ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Spare:{" "}
                        <b>
                          {p.spareLebarCm} × {p.spareTinggiCm} cm
                        </b>{" "}
                        · {formatM2(p.m2PerSisi)} m²/sisi
                        {p.sisi > 1 ? ` × ${p.sisi} sisi` : ""}
                      </span>
                      <span className="font-bold">{formatM2(p.m2Total)} m²</span>
                    </div>
                  ) : (
                    <span className="text-xs text-muted">
                      Isi lebar &amp; tinggi (cm) untuk melihat pratinjau spare dan m².
                    </span>
                  )}
                  {p.spareKurang && (
                    <p className="mt-1 text-xs text-pending-ink">
                      Spare salah satu sisi &lt; 6 cm karena kelipatan 5 cm terdekat melebihi batas +10 cm.
                    </p>
                  )}
                </div>

                <div>
                  <div className="label">Kondisi bidang</div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {KONDISI.map((k) => {
                      const checked = b.kondisi.includes(k);
                      return (
                        <label
                          key={k}
                          className={`check-row rounded-lg border px-3 py-1.5 transition-colors duration-150 ease-out ${
                            checked ? "border-charcoal bg-bg font-bold" : "border-line hover:bg-bg"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleKondisi(b._key, k)}
                          />
                          <span>{k}</span>
                        </label>
                      );
                    })}
                  </div>
                  {b.kondisi.includes("Lainnya") && (
                    <div className="mt-2">
                      <label className="label" htmlFor={`b-klain-${b._key}`}>
                        Keterangan kondisi lainnya
                      </label>
                      <input
                        id={`b-klain-${b._key}`}
                        type="text"
                        autoComplete="off"
                        className="input"
                        placeholder="Jelaskan kondisi lainnya…"
                        value={b.kondisiLain}
                        onChange={(e) => updateBidang(b._key, { kondisiLain: e.target.value })}
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="label" htmlFor={`b-catatan-${b._key}`}>
                    Catatan bidang
                  </label>
                  <textarea
                    id={`b-catatan-${b._key}`}
                    rows={2}
                    className="input"
                    placeholder="Stopkontak, AC, sudut miring, dll.…"
                    value={b.catatan}
                    onChange={(e) => updateBidang(b._key, { catatan: e.target.value })}
                  />
                </div>

                <div className="space-y-3 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold">
                      Foto bidang{" "}
                      {savedPhotos.length > 0 && (
                        <span className="font-normal text-muted tabular-nums">({savedPhotos.length})</span>
                      )}
                    </span>

                    {savedBidangId && surveyId ? (
                      <>
                        <input
                          ref={(el) => {
                            fileInputs.current[savedBidangId] = el;
                          }}
                          type="file"
                          accept="image/*"
                          multiple
                          hidden
                          onChange={(e) => {
                            void handleFilesSelected(savedBidangId, e.target.files);
                            e.target.value = "";
                          }}
                        />
                        <input
                          ref={(el) => {
                            cameraInputs.current[savedBidangId] = el;
                          }}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          hidden
                          onChange={(e) => {
                            void handleFilesSelected(savedBidangId, e.target.files);
                            e.target.value = "";
                          }}
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => cameraInputs.current[savedBidangId]?.click()}
                            className="btn-ghost"
                          >
                            <CameraIcon width={18} height={18} className="text-gold-600" />
                            Kamera
                          </button>
                          <button
                            type="button"
                            onClick={() => fileInputs.current[savedBidangId]?.click()}
                            className="btn-ghost"
                          >
                            <ImageIcon width={18} height={18} className="text-gold-600" />
                            Galeri
                          </button>
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-muted">Simpan survey dulu untuk menambah foto.</span>
                    )}
                  </div>

                  {queueItems.length > 0 && (
                    <div className="space-y-1.5">
                      {queueItems.map((u) => (
                        <div
                          key={u.key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-bold">{u.name}</div>
                            <div className={u.status === "gagal" ? "text-red-700" : "text-muted"}>
                              {UPLOAD_TEXT[u.status]}
                              {u.message && ` · ${u.message}`}
                            </div>
                          </div>
                          {u.status === "gagal" && savedBidangId && (
                            <button
                              type="button"
                              aria-label="Tutup error upload"
                              onClick={() => removeUploadItem(savedBidangId, u.key)}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink"
                            >
                              <XIcon width={16} height={16} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {savedPhotos.length > 0 && savedBidangId && (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {savedPhotos.map((ph) => {
                        const canDelete = canReview || ph.uploaded_by === currentUserId;
                        return (
                          <div key={ph.id} className="relative overflow-hidden rounded-lg border border-line bg-bg">
                            <a href={ph.url} target="_blank" rel="noreferrer" className="block">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ph.thumbUrl}
                                alt={`Foto ${b.nama.trim() || `Bidang ${i + 1}`}`}
                                width={ph.width ?? 480}
                                height={ph.height ?? 480}
                                loading="lazy"
                                className="aspect-square w-full object-cover"
                              />
                            </a>
                            {canDelete && (
                              <button
                                type="button"
                                disabled={deletingPhotoId === ph.id}
                                aria-label="Hapus foto"
                                onClick={() => void handleDeletePhoto(savedBidangId, ph.id)}
                                className="absolute top-1 right-1 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white transition-colors duration-150 ease-out hover:bg-red-700 disabled:opacity-50 pointer-fine:h-8 pointer-fine:w-8"
                              >
                                <XIcon width={14} height={14} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={bidang.length >= MAX_BIDANG}
          onClick={addBidang}
          className="btn-ghost w-full border-dashed py-3"
        >
          + Tambah bidang
        </button>
      </section>

      <div className="card space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
          <span className="text-muted">
            {bidang.length} bidang · {tinggi3mCount} bidang &gt; 3 m
          </span>
          <span className="text-base font-bold">Total {formatM2(totalPreview)} m²</span>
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

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className="btn-primary flex-1 py-3 sm:flex-none sm:px-8">
            {saving ? "Menyimpan…" : surveyId ? "Simpan perubahan" : "Simpan survey"}
          </button>
          {surveyId ? (
            <Link href={`/survey/${surveyId}`} className="btn-ghost">
              Lihat detail →
            </Link>
          ) : (
            <Link href="/survey" className="btn-ghost">
              Batal
            </Link>
          )}
        </div>
      </div>
    </form>
  );
}
