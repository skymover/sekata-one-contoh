-- Sampul & tag foto per project dihitung di Postgres. Sebelumnya getProjectCovers/getProjectSearch
-- (src/lib/data.ts) select semua baris photos lalu group di JS: terpotong max-rows PostgREST (1000)
-- begitu foto > 1000. Keduanya security invoker: RLS photos tetap berlaku untuk pemanggil.

-- Satu baris per project yang punya foto: jumlah foto + max_thumbs foto terbaru (jsonb array, terbaru
-- dulu). Kolom foto = PHOTO_COLUMNS di src/lib/types.ts; ubah keduanya bersamaan.
create or replace function public.project_covers(max_thumbs int default 4)
returns table (project_id uuid, photo_count int, thumbs jsonb)
language sql
stable
security invoker
set search_path = public
as $$
  select c.project_id, c.photo_count, coalesce(t.thumbs, '[]'::jsonb)
  from (
    select p.project_id, count(*)::int as photo_count
    from public.photos p
    group by p.project_id
  ) c
  cross join lateral (
    select jsonb_agg(to_jsonb(r) - 'created_at' order by r.created_at desc, r.id desc) as thumbs
    from (
      -- Top-N per project lewat index photos_project_idx (project_id, created_at desc).
      select p.id, p.project_id, p.path, p.thumb_path, p.taken_at, p.tags, p.category,
             p.ai_tags, p.ai_status, p.tags_reviewed, p.caption, p.created_at
      from public.photos p
      where p.project_id = c.project_id
      order by p.created_at desc, p.id desc
      limit greatest(max_thumbs, 0)
    ) r
  ) t;
$$;

-- Tag desain distinct dari foto per project (untuk teks pencarian). Project tanpa tag foto tidak muncul.
create or replace function public.project_photo_tags()
returns table (project_id uuid, tags text[])
language sql
stable
security invoker
set search_path = public
as $$
  select p.project_id, array_agg(distinct t.tag order by t.tag)
  from public.photos p
  cross join lateral unnest(p.tags) as t (tag)
  group by p.project_id;
$$;

-- Hanya user login (default Postgres/Supabase juga memberi execute ke public & anon).
revoke execute on function public.project_covers(int) from public, anon;
revoke execute on function public.project_photo_tags() from public, anon;
grant execute on function public.project_covers(int) to authenticated;
grant execute on function public.project_photo_tags() to authenticated;

notify pgrst, 'reload schema';
