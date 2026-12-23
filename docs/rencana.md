# Yang sudah ada dan rencananya

Diperbarui 24 Desember 2026. Kegunaan tiap halaman ada di [README](../README.md#untuk-apa).

## Sudah dipakai di web asli

- Analisis penjualan: 11 halaman, dari ringkasan sampai baris item.
- Pohon dokumen: QUO, SO, dan RO tersambung lewat nomor JO.
- Follow-up dan data yang kosong diisi langsung di web.
- Tarikan data dari Accurate lewat API resmi, lewat tombol dan tiap Jumat.
- Ask AI: tanya jawab data sesuai hak akses penanya. AI menyusun draft dokumen, user yang menekan simpan.
- Pengiriman katalog dan sampel.
- Akun per tim, log perubahan, dan cadangan mingguan.

## Urutan pengerjaan

1. Domain dan email sistem.
2. Pindah hosting ke VPS.
3. Lapangan.
4. FAP.
5. Pengiriman tahap 2, lalu inventory.
6. Design.
7. Leads dan forecast.

## Rencana per divisi

Arahnya satu: tiap divisi mengisi bagiannya sendiri, dan divisi lain melihat statusnya tanpa bertanya lewat chat. Semuanya bertemu di project, yang lahir dari SO.

```mermaid
flowchart LR
  L[Leads] --> Q[Penawaran]
  Q --> SO[SO] --> P[Project]
  P --> LAP[Lapangan: survey, pasang, selesai]
  P --> BRG[Barang: pesan, tiba, siap]
  P --> INV[Invoice: DP, pelunasan]
  P --> DSN[Design: hanya untuk custom]
  BRG --> STK[Inventory]
  KRM[Kiriman katalog dan sampel] --> STK
```

Jalur dalam satu project berjalan sejajar, masing-masing dengan statusnya sendiri. Pemasangan bisa sudah dijadwalkan sementara pelunasan belum masuk.

| Divisi | Sudah ada | Berikutnya | Status |
| --- | --- | --- | --- |
| [Lapangan](#lapangan) | Modul lama, sedang ditutup | Project otomatis dari SO, survey, jadwal, foto | Menunggu aba-aba |
| [FAP](#fap-finance-dan-purchasing) | Belum ada | Pesanan barang, hutang, piutang | Konsultasi Januari 2027 |
| [Operational](#operational) | Pengiriman katalog dan sampel | Penyesuaian kolom, lalu inventory | Menunggu catatan manual |
| [Design](#design) | Belum ada | Request, revisi, dan persetujuan | Sesudah FAP |
| [Sales](#sales) | Analisis, follow-up, Ask AI | Leads, forecast, profil klien | Leads dan forecast paling akhir |
| [Owner dan Management](#owner-dan-management) | Semua halaman Analisis | Ringkasan harian | Konsep |

Tanggal selesainya belum ditetapkan. Yang sudah diputuskan hanya urutannya.

### Lapangan

- **Yang dibangun:** SO otomatis menjadi project dan alamatnya diisi manual. SPV mengisi survey (ukuran bidang dan foto), jadwal pasang, dan foto hasil dari HP.
- **Contoh pemakaian:** SPV membuka project di HP, melihat barangnya sudah siap atau belum, lalu menjadwalkan pemasangan. Sales melihat perkembangannya tanpa bertanya.
- **Modal yang sudah ada:** peta, galeri, upload foto, dan survey dari modul lama. Kodenya masih ada, tapi alurnya diubah menjadi jalur sejajar.
- **Mulai:** project 2027. Project 2026 yang masih jalan bisa ditambah manual.

### FAP (finance dan purchasing)

- **Yang dibangun:** barang dipesan, barang tiba, hutang ke supplier, dan piutang dari klien, semuanya menempel ke project.
- **Contoh pemakaian:** FAP menandai barang tiba, lalu Lapangan langsung tahu barangnya siap. Management melihat project mana yang sudah selesai tapi belum lunas.
- **Hak akses:** nilai uang disimpan terpisah dan hanya terbaca FAP, Owner, dan Management. Sales cukup melihat statusnya.
- **Perlu dijawab dulu bersama FAP:** siapa yang memesan dan menyetujui, dicatat di mana sekarang, kapan dihitung hutang (barang tiba atau faktur datang), dan bagaimana terminnya.
- **Halangan:** web belum punya akses ke data pembelian, penerimaan barang, dan faktur di Accurate.

### Operational

- **Tahap 2 Pengiriman:** kolomnya disesuaikan dengan catatan manual yang dipakai sekarang.
- **Inventory:** berapa yang masuk, keluar, dan tersisa. Barang tiba menambah stok, kiriman menguranginya.
- **Contoh pemakaian:** sebelum mengirim katalog, tim Operational melihat sisanya dan siapa yang belum mengembalikan.
- **Perlu diputuskan dulu:** stok barang tetap dibaca dari Accurate dan web hanya mencatat katalog dan sampel, atau semuanya dicatat di web. Jangan sampai ada dua angka stok.

### Design

- **Yang dibangun:** request, preview, revisi, dan file siap cetak (FA), pindah dari Trello.
- **Contoh pemakaian:** Sales mengirim request dari halaman project. Design mengunggah preview, revisinya tercatat, dan FA yang disetujui langsung terlihat di project.
- **Hanya muncul** di project yang membeli custom design.

### Sales

- **Leads:** calon klien sebelum ada penawaran. Maunya terisi otomatis, tapi caranya belum ketemu.
- **Forecast:** perkiraan dari penawaran yang masih terbuka dan leads. Penawaran yang mirip tidak boleh dihitung dua kali.
- **Profil klien dan project:** dokumen, lampiran, dan riwayat perubahan di satu halaman, dan bisa diekspor.
- **Contoh pemakaian:** sebelum menelepon klien, Sales membuka profilnya dan melihat penawaran terakhir, project yang berjalan, dan catatan follow-up.
- **Dokumen lewat Ask AI** baru untuk Developer. Untuk yang lain menunggu akses Accurate per orang.

### Owner dan Management

- **Ringkasan harian:** hasil hari itu, penyebabnya, dan 3 sampai 5 hal yang perlu dikerjakan.
- **Management** nanti membaca data Sales dan FAP. Owner membaca semuanya.
- **Contoh pemakaian:** pagi hari, Owner membuka satu halaman dan tahu project mana yang tertahan dan di divisi mana.
- Masih konsep, belum dijadwalkan.

## Rencana salinan contoh ini

- Web contoh dibuka sampai 5 Januari 2027, lalu tertutup sendiri.
- Issue dan Pull Request dibaca pemilik repo. Usulan yang diterima dipindahkan ke web asli.
- Ask AI dan simpan data belum dijadwalkan di sini, karena butuh database dan kuota AI sendiri.

## Masukan yang paling dicari

- Halaman mana yang membingungkan saat pertama dibuka?
- Angka mana yang tidak jelas artinya?
- Apa yang rusak atau sempit di HP?
- Di rencana per divisi, langkah mana yang terasa janggal atau kurang?
- Bagian kode mana yang sebaiknya dipecah atau disederhanakan?
