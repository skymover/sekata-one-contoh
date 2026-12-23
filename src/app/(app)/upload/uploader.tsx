"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { discardUpload, registerPhoto, tagPhoto } from "@/actions/photos";
import { CameraIcon, ImageIcon, XIcon } from "@/components/icons";
import { ProjectPicker, type PickerOption } from "@/components/project-picker";
import { FIX_ERROR_TEXT, getFix, type FixResult } from "@/lib/geo";
import { prepareImage, readMeta } from "@/lib/image";
import { PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/photo-category";
import { createClient } from "@/lib/supabase/client";

type ItemStatus = "antre" | "proses" | "upload" | "simpan" | "ai" | "selesai" | "gagal";

type Item = {
  key: string;
  file: File;
  preview: string;
  status: ItemStatus;
  message?: string;
  /** Diambil lewat tombol Kamera (bukan dari galeri) → boleh pakai lokasi HP kalau EXIF tanpa GPS. */
  fromCamera: boolean;
  /** Keterangan lokasi setelah diproses: "GPS foto", "lokasi HP ±12 m", "tanpa lokasi (…)". */
  gpsText?: string;
};

const STATUS_TEXT: Record<ItemStatus, string> = {
  antre: "Menunggu",
  proses: "Mengecilkan foto…",
  upload: "Mengunggah…",
  simpan: "Menyimpan…",
  ai: "Menyelesaikan…",
  selesai: "Selesai",
  gagal: "Gagal",
};

export function Uploader({
  projects,
  initialProject,
}: {
  projects: PickerOption[];
  initialProject: string;
}) {
  const [projectId, setProjectId] = useState(
    projects.some((p) => p.id === initialProject) ? initialProject : "",
  );
  // Sengaja tanpa default: kategori harus dipilih sadar supaya foto tidak salah masuk.
  const [category, setCategory] = useState<PhotoCategory | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  // Lokasi HP diminta saat tombol Kamera ditekan (butuh gesture user untuk izin), dipakai foto kamera berikutnya.
  const fixRef = useRef<{ at: number; result: Promise<FixResult> } | null>(null);

  function openCamera() {
    // Fix lebih tua dari 2 menit dianggap basi (orang bisa sudah pindah ruangan/lokasi).
    if (!fixRef.current || Date.now() - fixRef.current.at > 120000) {
      fixRef.current = { at: Date.now(), result: getFix() };
    }
    cameraRef.current?.click();
  }

  // Preview URL dibersihkan saat komponen dilepas.
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function update(key: string, patch: Partial<Item>) {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function addFiles(files: FileList | null, fromCamera = false) {
    if (!files) return;
    const added = [...files]
      .filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name))
      .map((file) => ({
        key: crypto.randomUUID(),
        file,
        preview: URL.createObjectURL(file),
        status: "antre" as const,
        fromCamera,
      }));
    added.forEach((i) => previews.current.add(i.preview));
    setItems((list) => [...list, ...added]);
  }

  async function uploadOne(item: Item) {
    const supabase = createClient();
    const id = crypto.randomUUID();
    const base = `${projectId}/${id}`;
    // true = mungkin sudah ada file di storage yang belum tercatat di tabel photos.
    let unregistered = false;
    try {
      update(item.key, { status: "proses" });
      const [meta, img] = await Promise.all([readMeta(item.file), prepareImage(item.file)]);
      let gpsText = meta.lat !== null ? "GPS foto" : "tanpa GPS";
      if (meta.lat === null && item.fromCamera && fixRef.current) {
        const r = await fixRef.current.result;
        if ("fix" in r) {
          meta.lat = r.fix.lat;
          meta.lng = r.fix.lng;
          gpsText = `lokasi HP ±${r.fix.accuracy} m`;
        } else {
          gpsText = `tanpa lokasi (${FIX_ERROR_TEXT[r.error]})`;
        }
      }

      update(item.key, { status: "upload", gpsText });
      const opts = { contentType: "image/jpeg", upsert: false };
      unregistered = true;
      const [a, b] = await Promise.all([
        supabase.storage.from("photos").upload(`${base}.jpg`, img.full, opts),
        supabase.storage.from("photos").upload(`${base}_thumb.jpg`, img.thumb, opts),
      ]);
      if (a.error || b.error) throw new Error((a.error ?? b.error)!.message);

      update(item.key, { status: "simpan" });
      const res = await registerPhoto({
        id,
        projectId,
        path: `${base}.jpg`,
        thumbPath: `${base}_thumb.jpg`,
        width: img.width,
        height: img.height,
        ...meta,
        category,
      });
      // Server sudah menjawab: berhasil = file tercatat, gagal = file sudah dihapus registerPhoto.
      unregistered = false;
      if (res.error) throw new Error(res.error);

      update(item.key, { status: "ai" });
      const tagged = await tagPhoto(id);
      update(item.key, {
        status: "selesai",
        message: tagged.tags?.length ? `Saran tag: ${tagged.tags.join(", ")}` : undefined,
      });
    } catch (e) {
      // Upload sebagian / gagal sebelum tercatat: buang file yang sempat naik supaya tidak yatim.
      if (unregistered) discardUpload(projectId, id).catch(() => {});
      update(item.key, { status: "gagal", message: e instanceof Error ? e.message : String(e) });
    }
  }

  async function start() {
    if (!projectId || !category) return;
    setRunning(true);
    const queue = items.filter((i) => i.status === "antre" || i.status === "gagal");
    // 2 foto sekaligus: cukup cepat tanpa membebani sinyal HP.
    const workers = [0, 1].map(async () => {
      while (queue.length) await uploadOne(queue.shift()!);
    });
    await Promise.all(workers);
    setRunning(false);
  }

  const pending = items.filter((i) => i.status === "antre" || i.status === "gagal").length;
  const doneCount = items.filter((i) => i.status === "selesai").length;

  if (projects.length === 0) {
    return (
      <p className="card p-6 text-sm text-muted">
        Belum ada project. Admin perlu{" "}
        <Link href="/projects/new" className="link underline">
          membuat project
        </Link>{" "}
        dulu.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-4 p-4">
        <div>
          <label className="label" htmlFor="project">Project</label>
          <ProjectPicker
            id="project"
            value={projectId}
            onChange={setProjectId}
            disabled={running}
            options={projects}
          />
        </div>

        <div>
          <div className="label">Kategori foto</div>
          <div className="flex flex-wrap gap-2">
            {PHOTO_CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                disabled={running}
                aria-pressed={category === c.key}
                onClick={() => setCategory(c.key)}
                className={`chip ${category === c.key ? "border-ink bg-ink text-bg" : "hover:bg-bg"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        {/* capture = langsung buka kamera belakang di HP (di desktop jadi pemilih file biasa). */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            addFiles(e.target.files, true);
            e.target.value = "";
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={openCamera}
            disabled={running}
            className="flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line bg-bg py-6 text-sm text-muted transition-colors duration-150 ease-out hover:border-gold-400 disabled:opacity-50"
          >
            <CameraIcon width={28} height={28} className="mb-1 text-gold-600" />
            <span className="text-base font-bold text-ink">Kamera</span>
            Lokasi ikut tercatat
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={running}
            className="flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line bg-bg py-6 text-sm text-muted transition-colors duration-150 ease-out hover:border-gold-400 disabled:opacity-50"
          >
            <ImageIcon width={28} height={28} className="mb-1 text-gold-600" />
            <span className="text-base font-bold text-ink">Galeri</span>
            Bisa pilih banyak
          </button>
        </div>

        <button
          type="button"
          className="btn-primary w-full py-3"
          disabled={!projectId || !category || pending === 0 || running}
          onClick={start}
        >
          {running ? "Mengunggah…" : pending ? `Upload ${pending} foto` : "Upload"}
        </button>
        {items.length > 0 &&
          (!projectId || !category ? (
            <p className="text-center text-sm text-pending-ink">
              {!projectId ? "Pilih project dulu." : "Pilih kategori foto dulu."}
            </p>
          ) : (
            pending > 0 &&
            !running && (
              <p className="text-center text-xs text-muted">
                {pending} foto → <b className="text-ink">{projects.find((p) => p.id === projectId)?.label}</b> ·{" "}
                <b className="text-ink">{PHOTO_CATEGORIES.find((c) => c.key === category)?.label}</b>
              </p>
            )
          ))}
      </div>

      {items.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="tabular-nums">
              {doneCount}/{items.length} selesai
            </span>
            {!running && doneCount > 0 && (
              <button
                type="button"
                className="link tap -my-3 text-xs"
                onClick={() => setItems((l) => l.filter((i) => i.status !== "selesai"))}
              >
                Bersihkan yang selesai
              </button>
            )}
          </div>
          {items.map((item) => (
            <div key={item.key} className="card flex items-center gap-3 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.preview} alt="" className="h-14 w-14 shrink-0 rounded-md object-cover" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{item.file.name}</div>
                <div
                  className={`text-xs ${
                    item.status === "gagal" ? "text-red-700" : item.status === "selesai" ? "text-done" : "text-muted"
                  }`}
                >
                  {STATUS_TEXT[item.status]}
                  {item.gpsText && ` · ${item.gpsText}`}
                  {item.message && ` · ${item.message}`}
                </div>
              </div>
              {item.status === "antre" && !running && (
                <button
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-150 ease-out hover:bg-bg hover:text-ink"
                  aria-label="Hapus"
                  onClick={() => {
                    URL.revokeObjectURL(item.preview);
                    setItems((l) => l.filter((i) => i.key !== item.key));
                  }}
                >
                  <XIcon width={18} height={18} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
