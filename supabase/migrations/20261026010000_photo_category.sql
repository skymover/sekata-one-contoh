-- Kategori foto: before / desain / cetakan / progress / after, untuk filter galeri & before-after.
alter table public.photos
  add column category text check (category in ('before', 'design', 'material', 'progress', 'after'));

create index photos_category_idx on public.photos (category);
