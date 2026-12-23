-- Ask AI (developer): hapus dokumen juga lewat kartu + tombol. Salinan lengkap dokumennya disimpan di ai_draf.hasil sebelum dihapus.
alter table public.ai_draf drop constraint if exists ai_draf_jenis_check;
alter table public.ai_draf add constraint ai_draf_jenis_check check (jenis in ('quo', 'so', 'ro', 'hapus'));
