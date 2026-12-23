# Sekata — Design Guideline

Acuan visual webapp Sekata. Semua halaman dan komponen baru ikut file ini. Sumber brand: logo "SEKATA living" gold
(`Dropbox/(2019) SEKATA LIVING/.../LOGO/SEKATA - LOGO - FINAL/SEKATA - GOLD/SEKATA - gold.jpg`).

## Karakter

Minimal, tenang, mewah tanpa ramai: banyak ruang kosong, garis tipis, satu aksen emas. Foto project (interior) jadi
"hiasan" utama, bukan ornamen UI. Tetap aplikasi kerja lapangan: kontras tinggi, tombol besar, terbaca di bawah matahari.

## Warna

Diambil dari logo (charcoal + gradasi emas).

| Token | Hex | Pakai untuk |
|---|---|---|
| `--charcoal` | `#3A3A3C` | warna brand utama: header/nav, tombol utama, teks utama |
| `--gold-300` | `#D9BC90` | emas terang: teks/ikon emas di atas charcoal, highlight |
| `--gold-400` | `#C1A576` | emas brand (tengah gradasi): garis aksen, ring fokus di charcoal, badge, latar tombol sekunder |
| `--gold-600` | `#997D4D` | emas gelap: ujung gradasi, ikon besar & ring fokus di latar terang |
| `--gold-700` | `#7A5F30` | emas untuk TEKS/link di latar terang (satu-satunya emas yang lolos kontras di putih) |
| `--bg` | `#F7F5F1` | latar halaman (off-white hangat) |
| `--card` | `#FFFFFF` | kartu, input |
| `--line` | `#E6E1D8` | border 1px |
| `--muted` | `#6B6760` | teks sekunder, label |

Gradasi emas (hanya untuk logo, hero, atau garis aksen tipis, jangan untuk teks kecil atau latar tombol):
`linear-gradient(135deg, #D9BC90 0%, #C1A576 50%, #997D4D 100%)`

Warna status (fungsional, jangan diganti emas): ongoing `#2563EB`, pending `#C27A0E`, done `#15803D`, error `#DC2626`.

**Kontras (WCAG AA ≥ 4.5:1 untuk teks):**
- `#3A3A3C` di `#F7F5F1` = 10.4 ✓ · putih di `#3A3A3C` = 11.4 ✓
- `#D9BC90` di `#3A3A3C` = 6.2 ✓ · `#C1A576` di `#3A3A3C` = 4.8 ✓
- `#7A5F30` di putih = 6.0 ✓ · `#C1A576` di putih = **2.4 ✗** (jangan pakai emas brand untuk teks di latar terang)

## Tipografi

- Font: **Lato** (Google Fonts via `next/font/google`), weight 300 / 400 / 700 + italic 300 (italic hanya dimuat di `/login` untuk tagline). Ganti Geist.
- Body 16px (min 16px di input supaya iOS tidak zoom), line-height 1.5, weight 400.
- Judul halaman: Lato 300–400, ukuran besar, warna charcoal.
- Label seksi / eyebrow: HURUF BESAR kecil (12–13px), `letter-spacing: 0.2em`, weight 400, warna `--muted` atau `--gold-700`. Ini gaya logo (huruf renggang).
- Aksen italic tipis (Lato Light Italic) boleh untuk tagline/subjudul pendek, seperti "living" di logo. Jangan untuk paragraf.
- Angka (nilai, qty, tanggal di tabel): `font-variant-numeric: tabular-nums`.
- Logo jangan diketik ulang pakai font: wordmark SEKATA (A tanpa palang) adalah gambar. Pakai file logo (SVG/PNG transparan).

## Komponen

- **Header/nav**: latar `--charcoal`, wordmark SEKATA gold kecil (tinggi ±10px HP, ±13px desktop, seperti sekataliving.co.id), teks putih, item aktif garis bawah `--gold-400` 2px.
- **Tombol utama**: latar `--charcoal`, teks putih, hover sedikit lebih terang. **Tombol sekunder**: border `--line`, latar putih, teks charcoal. **Tombol aksen** (jarang, mis. CTA penting): latar `--gold-400`, teks `--charcoal`.
- **Link**: `--gold-700`, underline saat hover.
- **Fokus**: ring 2px + offset 2px, selalu terlihat (keyboard). Di latar terang `--gold-600` (3.9:1, lolos 3:1 untuk indikator non-teks); di charcoal (header/nav) `--gold-400`.
- **Kartu**: putih, border 1px `--line`, radius 8px, tanpa bayangan atau bayangan sangat halus.
- **Input**: tinggi ≥ 44px, border `--line`, fokus border `--gold-600` + ring `--gold-400`/25%.
- **Chip/badge**: radius penuh, border tipis; badge status pakai warna status, bukan emas.
- **Garis aksen**: garis emas 1–2px pendek (mis. 40px) di bawah judul seksi, boleh pakai gradasi.
- Radius 8px (kartu, tombol, input), sudut lebih kecil terasa lebih "premium" daripada sudut bulat besar.
- Ikon: line icon tipis (stroke 1.5), satu set saja.

## Layout

- Mobile dulu (dipakai orang lapangan). Tap target ≥ 44×44px, jarak antar tombol ≥ 8px.
- Ruang kosong lega: padding kartu 16–24px, jarak antar seksi 32–48px.
- Foto: rasio konsisten per grid (4:3 atau 1:1), tanpa border tebal; foto boleh full-bleed di header project.
- Dark mode (opsional, nanti): latar `#2E2E30`, permukaan `#3A3A3C`, teks `#F7F5F1`, aksen `--gold-300`.

## Gerak

Halus dan pendek: 150–200ms ease-out untuk hover/buka-tutup. Hormati `prefers-reduced-motion`. Tidak ada animasi dekoratif.

## Implementasi (Tailwind v4)

Token di `src/app/globals.css` (`:root` + `@theme inline`), mapping ke token lama:
`--accent` → `--charcoal` (tombol utama), `--accent-ink` → `#FFFFFF`, `--ink` → `#3A3A3C`, tambah `--gold-*`.
`viewport.themeColor` → `#3A3A3C`. Font: `Lato({ weight: ["300","400","700"], style: "normal", subsets: ["latin"], variable: "--font-lato" })`
→ `--font-sans: var(--font-lato)`. Italic terpisah di halaman yang memakainya: `Lato({ weight: "300", style: "italic", subsets: ["latin"] })` + `className`.

## Cek sebelum merge UI

- Kontras teks ≥ 4.5:1 (lihat tabel di atas), fokus keyboard terlihat, tap target ≥ 44px.
- Tidak ada emas brand (`#C1A576`) sebagai warna teks di latar terang.
- Review dengan skill `web-interface-guidelines` (aksesibilitas, form, mobile) dan `ui-ux-pro-max` untuk pilihan layout/komponen.
