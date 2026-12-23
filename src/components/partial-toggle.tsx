"use client";

/** Bulatan setengah terisi = tahap baru sebagian (glyph ◐ tidak ada di font aplikasi). */
export function HalfDot({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 rounded-full border-2 border-current ${className}`}
      style={{ background: "linear-gradient(90deg, currentColor 50%, transparent 50%)" }}
    />
  );
}

/** Pilihan Beres / Sebagian untuk tahap yang bisa jalan sebagian. */
export function PartialToggle({
  value,
  onChange,
  name,
}: {
  value: boolean;
  onChange: (partial: boolean) => void;
  /** Kalau diisi, ikut terkirim di form sebagai "1" (sebagian) / "0". */
  name?: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {name && <input type="hidden" name={name} value={value ? "1" : "0"} />}
      {(
        [
          [false, "✓ Beres"],
          [true, "Sebagian"],
        ] as const
      ).map(([partial, label]) => (
        <button
          key={label}
          type="button"
          aria-pressed={value === partial}
          onClick={() => onChange(partial)}
          className={`chip justify-center ${
            value === partial ? "border-accent bg-accent text-accent-ink" : "hover:bg-bg"
          }`}
        >
          {partial && <HalfDot />}
          {label}
        </button>
      ))}
    </div>
  );
}
