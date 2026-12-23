-- Akun yang belum mengganti password awal tidak boleh membaca data apa pun lewat API database (halamannya memang sudah tertutup,
-- tetapi aturan tabel lama tidak ikut memeriksa). Akun demo tidak pernah melihat harga modal, peran apa pun yang dipilih.
create or replace function public.akun_aktif() returns boolean
  language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not must_set_password);
$$;
revoke execute on function public.akun_aktif() from public, anon;
grant execute on function public.akun_aktif() to authenticated, service_role;

create or replace function public.has_team(t text) returns boolean
  language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not must_set_password and t = any (teams));
$$;
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not must_set_password and role = 'admin');
$$;

do $$
declare t text;
begin
  foreach t in array array['projects', 'photos', 'materials', 'material_history', 'status_updates', 'surveys', 'survey_bidang', 'survey_photos', 'design_tags'] loop
    execute format('drop policy if exists "akun aktif" on public.%I', t);
    execute format('create policy "akun aktif" on public.%I as restrictive for all to authenticated using (public.akun_aktif()) with check (public.akun_aktif())', t);
  end loop;
end $$;
-- profil sendiri tetap terbaca: dipakai halaman ganti password
drop policy if exists "akun aktif" on public.profiles;
create policy "akun aktif" on public.profiles as restrictive for select to authenticated using (id = auth.uid() or public.akun_aktif());

alter policy "photos bucket read" on storage.objects using (bucket_id = 'photos' and public.akun_aktif());
alter policy "material prices read" on public.material_prices
  using (public.is_admin() or (public.has_team('boss') and coalesce((auth.jwt() -> 'app_metadata' ->> 'demo')::boolean, false) = false));
