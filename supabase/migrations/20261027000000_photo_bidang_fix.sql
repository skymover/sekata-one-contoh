-- Kategori foto baru "Note bidang" (foto catatan cek bidang dari SPV).
alter table public.photos drop constraint photos_category_check;
alter table public.photos
  add constraint photos_category_check
  check (category in ('before', 'bidang', 'design', 'material', 'progress', 'after'));
