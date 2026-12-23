-- Jenis barang jadi ceklis: satu project bisa banyak jenis (custom, general, akustik panel, ...).
-- Daftar & alurnya ada di src/lib/stages.ts (ITEMS).
alter table public.projects add column item_types text[] not null default '{}';
update public.projects set item_types = array[item_type] where item_type is not null;
alter table public.projects drop column item_type;
