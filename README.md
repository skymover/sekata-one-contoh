# Sekata One (salinan contoh)

Web internal untuk penjualan, penawaran, dan pengiriman, dengan asisten AI yang membaca data Accurate.

Repo ini salinan untuk dilihat dan dicoba. Semua nama, nomor, dan angka di dalamnya palsu. Repo dan web yang dipakai kantor terpisah, jadi perubahan di sini tidak menyentuhnya.

## Untuk apa

Penawaran, order, dan permintaan barang dicatat di Accurate, sedangkan follow-up dan data klien di spreadsheet. Sekata One menggabungkannya, jadi pertanyaan sehari-hari bisa dijawab dari satu tempat.

| Siapa | Kebutuhannya | Halaman |
| --- | --- | --- |
| Sales | Penawaran mana yang perlu ditanyakan lagi ke klien, lalu mencatat hasilnya | Summary & follow-ups |
| Sales | Klien dan consultant mana yang paling sering order | Clients, Consultants |
| Owner, Management | Penjualan dibanding target dan tahun lalu, per perusahaan dan per bulan | Sales Analysis, Sales by company, Monthly sales |
| Owner, Management | Berapa penawaran yang jadi order, dan berapa yang gagal | Quotations & success rate |
| Owner, Management | Produk apa yang laku dan sebesar apa diskonnya | Products & categories, Prices & discounts |
| Sales, Management | Data mana yang masih kosong atau perlu dicek | Missing data |
| Semua di atas | Mencari satu dokumen sampai baris itemnya | Data explorer |

Dua kegunaan lain hanya ada di web asli:

- **Ask AI:** bertanya soal data dengan bahasa biasa, dan menyusun draft dokumen yang disimpan sendiri oleh user.
- **Pengiriman:** tim Operational mencatat katalog dan sampel yang dipinjam, diberikan, dan kembali.

## Rencana ke depan

Sekarang baru penjualan dan pengiriman katalog. Divisi lain menyusul satu per satu, dan semuanya bertemu di project yang lahir dari SO.

| Urutan | Divisi | Yang dibangun |
| --- | --- | --- |
| 1 | Lapangan | Project otomatis dari SO, survey, jadwal pasang, foto dari HP |
| 2 | FAP (finance dan purchasing) | Pesanan barang, barang tiba, hutang, piutang |
| 3 | Operational | Penyesuaian pengiriman, lalu inventory |
| 4 | Design | Request, preview, revisi, dan persetujuan |
| 5 | Sales | Leads dan forecast |

Contoh pemakaian tiap divisi, hak akses, dan hal yang belum diputuskan ada di [docs/rencana.md](docs/rencana.md#rencana-per-divisi).

## Web contoh

https://sekata-one-contoh.vercel.app, tanpa login, ditutup 6 Januari 2027. Tujuannya mencari masukan tentang tampilan dan alurnya. Yang bisa dicoba:

1. Di Sales Analysis, klik salah satu kotak. Halaman rinciannya terbuka.
2. Ganti periode, perusahaan, atau sales di filter. Angkanya ikut berubah.
3. Di Quotations & success rate, telusuri penawaran yang masih terbuka.
4. Di Data explorer, cari satu nomor dokumen.
5. Buka juga dari HP.

Kalau ada yang membingungkan atau rusak, [laporkan lewat Issues](docs/ikut-mengerjakan.md#lapor-masalah-atau-usul).

## Jalankan di komputer sendiri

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
