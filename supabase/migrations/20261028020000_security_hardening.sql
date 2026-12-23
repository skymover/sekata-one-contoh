-- Pengetatan akses (review 28 Okt). Jalankan SETELAH kode yang insert status_updates & resolve flag
-- lewat admin client sudah live, karena policy insert/resolve langsung dari browser dicabut di sini.

-- Akun baru: role/tim TIDAK dari metadata (metadata bisa diisi sendiri saat signup).
-- Akun pertama jadi superuser; sisanya SPV, tim diset admin lewat /admin/users (createUser).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role, teams)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when not exists (select 1 from public.profiles) then 'admin'::public.user_role else 'spv' end,
    '{spv}'
  );
  return new;
end;
$$;

-- Update status hanya lewat server action: trigger apply_status_update menyalin status, progress,
-- tahap, dan tagihan ke project, sementara aturan tim & foto After cuma dicek di server action.
drop policy if exists "updates insert own" on public.status_updates;

-- Saran AI hanya untuk foto sendiri (atau superuser).
create or replace function public.set_ai_tags(photo_id uuid, suggested text[], suggested_caption text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  update public.photos
     set ai_tags = coalesce(suggested, ai_tags),
         ai_status = case when suggested is null then 'error' else 'done' end,
         tags = case when not tags_reviewed and suggested is not null then suggested else tags end,
         caption = case when caption is null then suggested_caption else caption end
   where id = photo_id
     and (uploaded_by = auth.uid() or public.is_admin());
end;
$$;

-- Foto baru selalu internal: hanya superuser yang boleh membuat foto publik (mode publik v2).
drop policy if exists "photos insert own" on public.photos;
create policy "photos insert own" on public.photos for insert to authenticated
  with check (uploaded_by = auth.uid() and not is_public);

-- Resolve flag lewat server action (cuma isi resolved_at); lewat RLS penerima bisa ubah semua kolom.
drop policy if exists "flags resolve own" on public.flags;

notify pgrst, 'reload schema';
