# Cara ikut mengerjakan

## Lapor masalah atau usul

Buka tab **Issues**, klik **New issue**, lalu tulis: halaman, langkahnya, yang diharapkan, yang terjadi, dan perangkatnya. Screenshot boleh, karena datanya palsu.

## Mengubah kode

Butuh akun GitHub gratis.

1. Klik **Fork** di kanan atas. Salinannya masuk ke akunmu.
2. Buat perubahan di salinan itu. Untuk perubahan kecil, buka filenya di GitHub lalu klik ikon pensil.
3. Klik **Contribute**, lalu **Open pull request**. Jelaskan apa yang berubah dan kenapa.

Usulan yang diterima dipindahkan ke web asli oleh pemilik repo.

## Halaman contoh

- Tampilan dan perilaku: ubah `contoh/template.html`.
- Data: ubah `contoh/data.mjs`. Angkanya acak ber-seed, jadi hasilnya selalu sama.
- Lihat hasilnya: `npm run contoh`, lalu buka `contoh/jadi/index.html`. File itu hasil jadi, jangan diubah langsung.

Yang belum ada di halaman contoh: Ask AI, simpan data, dan Pull latest, karena butuh database.

## Aplikasi Next.js

```bash
npm install
npm test
npm run lint
cp .env.example .env.local
npm run dev
```

Dengan nilai contoh di `.env.local`, yang terbuka hanya halaman login. Untuk mencoba lebih jauh, buat project Supabase sendiri, jalankan `supabase/migrations` urut nama file, lalu isi kuncinya. Jalur ini belum pernah diuji dari nol.

Jangan pernah memasukkan kunci atau data klien asli ke Issue maupun Pull Request.
