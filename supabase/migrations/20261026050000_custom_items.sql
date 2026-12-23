-- "Item lain": barang jarang yang tidak ada di daftar jenis tetap. Nama bebas + alur pengadaan.
-- Bentuk: [{"name": "Kaca film dekoratif", "supply": "ready" | "indent" | "custom"}]
alter table public.projects add column custom_items jsonb not null default '[]';
