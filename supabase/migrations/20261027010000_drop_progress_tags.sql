-- Kategori "Progress pasang" dihapus: fotonya jadi tanpa kategori (masuk antrean review untuk dikategorikan ulang).
update public.photos set category = null where category = 'progress';

-- Tag desain hanya untuk foto After & Preview desain.
update public.photos
  set tags = '{}', tags_custom = false, tags_reviewed = true
  where category is null or category not in ('after', 'design');

alter table public.photos drop constraint photos_category_check;
alter table public.photos
  add constraint photos_category_check
  check (category in ('before', 'bidang', 'design', 'material', 'after'));
