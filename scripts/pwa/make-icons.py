"""Buat ikon + splash PWA dari huruf "A" logo Sekata (tanpa palang).

Jalankan dari root repo: python3 scripts/pwa/make-icons.py
Output: public/icons/*.png, public/splash/*.png, src/app/apple-icon.png
Bentuk A digambar ulang sebagai poligon (viewBox 54x57, diukur dari public/brand/sekata-logo-gold.png)
supaya tajam di 512 px; warna = gradasi emas DESIGN.md di atas charcoal.
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
CHARCOAL = (0x3A, 0x3A, 0x3C)
GOLD = [(0xD9, 0xBC, 0x90), (0xC1, 0xA5, 0x76), (0x99, 0x7D, 0x4D)]
# Huruf A logo: segitiga + celah miring di kaki kiri (lihat logo).
A_POLY = [(27, 0), (54, 57), (48, 57), (15.5, 37.5), (7.5, 57), (0, 57)]
A_W, A_H = 54, 57

# Splash iOS (portrait): (lebar px, tinggi px, device pixel ratio)
SPLASH = [
    (1320, 2868, 3),  # iPhone 16 Pro Max
    (1206, 2622, 3),  # iPhone 16 Pro
    (1290, 2796, 3),  # iPhone 14/15 Pro Max, 15/16 Plus
    (1179, 2556, 3),  # iPhone 14 Pro, 15, 15 Pro, 16
    (1284, 2778, 3),  # iPhone 12/13 Pro Max, 14 Plus
    (1170, 2532, 3),  # iPhone 12/13/14, 12/13 Pro
    (1125, 2436, 3),  # iPhone X/XS/11 Pro, 12/13 mini
    (1242, 2688, 3),  # iPhone XS Max, 11 Pro Max
    (828, 1792, 2),   # iPhone XR, 11
    (750, 1334, 2),   # iPhone SE 2/3, 8
]


def gradient(size: int) -> Image.Image:
    """Gradasi emas 135° (kiri atas terang → kanan bawah gelap)."""
    g = Image.new("RGB", (size, size))
    px = g.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            a, b, u = (GOLD[0], GOLD[1], t * 2) if t < 0.5 else (GOLD[1], GOLD[2], t * 2 - 1)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * u) for i in range(3))
    return g


def letter(height: int) -> Image.Image:
    """Huruf A emas transparan setinggi `height` px (digambar 4x lalu dikecilkan = anti-alias)."""
    ss = 4
    h = height * ss
    w = round(h * A_W / A_H)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).polygon([(x * w / A_W, y * h / A_H) for x, y in A_POLY], fill=255)
    side = max(w, h)
    grad = gradient(256).resize((side, side)).crop((0, 0, w, h))
    out = Image.new("RGBA", (w, h))
    out.paste(grad, (0, 0), mask)
    return out.resize((round(w / ss), height), Image.LANCZOS)


def tile(w: int, h: int, letter_h: int, dy: float = 0.0) -> Image.Image:
    bg = Image.new("RGBA", (w, h), CHARCOAL + (255,))
    a = letter(letter_h)
    # Pusat optik segitiga sedikit di bawah pusat kotak → geser naik sedikit.
    x = (w - a.width) // 2
    y = round((h - a.height) / 2 - a.height * 0.04 + dy)
    bg.alpha_composite(a, (x, y))
    return bg


def main() -> None:
    icons = ROOT / "public" / "icons"
    splash = ROOT / "public" / "splash"
    icons.mkdir(parents=True, exist_ok=True)
    splash.mkdir(parents=True, exist_ok=True)
    # "any": huruf 56% tinggi. "maskable": 40% supaya aman di zona lingkaran 80%.
    for s in (192, 512):
        tile(s, s, round(s * 0.56)).convert("RGB").save(icons / f"icon-{s}.png", optimize=True)
        tile(s, s, round(s * 0.40)).convert("RGB").save(icons / f"maskable-{s}.png", optimize=True)
    tile(180, 180, round(180 * 0.52)).convert("RGB").save(ROOT / "src" / "app" / "apple-icon.png", optimize=True)
    # Badge notifikasi Android: siluet putih di latar transparan (Android hanya memakai alfanya).
    a = letter(64)
    badge = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
    white = Image.new("RGBA", a.size, (255, 255, 255, 255))
    white.putalpha(a.split()[3])
    badge.alpha_composite(white, ((96 - a.width) // 2, (96 - a.height) // 2))
    badge.save(icons / "badge-96.png", optimize=True)
    for w, h, _ in SPLASH:
        tile(w, h, round(w * 0.22)).convert("RGB").save(splash / f"splash-{w}x{h}.png", optimize=True)


if __name__ == "__main__":
    main()
