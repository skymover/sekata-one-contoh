# Sekata One (salinan contoh)

Web internal untuk penjualan, penawaran, dan pengiriman, dengan asisten AI yang membaca data Accurate.

Repo ini salinan untuk dilihat dan dicoba. Semua nama, nomor, dan angka di dalamnya palsu. Repo dan web yang dipakai kantor terpisah, jadi perubahan di sini tidak menyentuhnya.

## Coba halamannya

```bash
git clone https://github.com/skymover/sekata-one-contoh.git
cd sekata-one-contoh
npm run contoh
```

Lalu buka `contoh/jadi/index.html` di browser. Cukup Node 24, tidak perlu `npm install`, kunci, atau database.

## Isi repo

| Folder | Isi |
| --- | --- |
| `contoh/` | Halaman analisis dengan data palsu. `template.html` = tampilannya, `data.mjs` = pembuat datanya |
| `src/app`, `src/components` | Web Next.js: login, halaman, API |
| `src/lib` | Aturan dan hitungan, dengan tes unit |
| `src/lib/ai` | Asisten AI: alat baca, draft dokumen, penjaga pertanyaan |
| `supabase/migrations` | Skema database dan aturan akses |

Yang tidak ada di sini: skrip penarik data dari Accurate, skrip cadangan, dan panduan internal. Beberapa komentar di kode masih menyebut file itu.

## Dokumentasi

- [Cara ikut mengerjakan](docs/ikut-mengerjakan.md)
- [Yang sudah ada dan rencananya](docs/rencana.md)
- [Desain](DESIGN.md)

Belum ada lisensi: kode boleh dilihat dan diusulkan perubahannya di sini, tapi belum untuk dipakai di tempat lain.
