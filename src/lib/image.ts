import exifr from "exifr";

export type PhotoMeta = { takenAt: string | null; lat: number | null; lng: number | null };

/** Baca tanggal & GPS dari EXIF. Foto dari WhatsApp biasanya sudah tidak punya EXIF. */
export async function readMeta(file: File): Promise<PhotoMeta> {
  try {
    const [tags, gps] = await Promise.all([
      exifr.parse(file, ["DateTimeOriginal", "CreateDate"]).catch(() => null),
      exifr.gps(file).catch(() => null),
    ]);
    const date: Date | undefined = tags?.DateTimeOriginal ?? tags?.CreateDate;
    const valid = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n !== 0;
    return {
      takenAt: date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
      lat: gps && valid(gps.latitude) ? gps.latitude : null,
      lng: gps && valid(gps.longitude) ? gps.longitude : null,
    };
  } catch {
    return { takenAt: null, lat: null, lng: null };
  }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Format foto tidak didukung browser ini (HEIC?). Coba kirim sebagai JPG."));
    };
    img.src = url;
  });
}

function toJpeg(img: HTMLImageElement, maxEdge: number, quality: number) {
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  return new Promise<{ blob: Blob; width: number; height: number }>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve({ blob, width, height }) : reject(new Error("Gagal kompres foto"))),
      "image/jpeg",
      quality,
    ),
  );
}

/** Kecilkan foto di HP sebelum upload: versi besar (2048px) + thumbnail (480px). */
export async function prepareImage(file: File) {
  const img = await loadImage(file); // browser sudah memutar sesuai orientasi EXIF
  const [full, thumb] = await Promise.all([toJpeg(img, 2048, 0.82), toJpeg(img, 480, 0.75)]);
  return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
}
