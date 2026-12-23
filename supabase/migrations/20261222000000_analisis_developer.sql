-- Web Analisis Penjualan di balik login (22 Des 2026). Aditif: tidak mengubah hak tim yang sudah ada.
-- Tim 'developer' SENGAJA terpisah dari role admin: akun demo juga admin, tapi tidak boleh melihat Analisis.

alter table public.profiles drop constraint if exists profiles_teams_check;
alter table public.profiles add constraint profiles_teams_check
  check (teams <@ array['spv', 'design', 'fap', 'sales', 'boss', 'developer']);

-- Hanya developer (atau service role / SQL langsung, auth.uid() null) yang boleh memberi atau mencabut 'developer'.
create or replace function public.guard_developer_team()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  before_dev boolean := false;
begin
  if tg_op = 'UPDATE' then
    before_dev := 'developer' = any (old.teams);
  end if;
  if ('developer' = any (new.teams)) is distinct from before_dev
     and auth.uid() is not null
     and not public.has_team('developer') then
    raise exception 'Hanya developer yang boleh mengubah akses developer' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_developer_team on public.profiles;
create trigger guard_developer_team
  before insert or update on public.profiles
  for each row execute function public.guard_developer_team();

-- File halaman Analisis (HTML + data). Bucket privat; upload hanya lewat service role (scripts/analisis/publish.mjs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('analisis', 'analisis', false, 10485760, array['text/html'])
on conflict (id) do nothing;

drop policy if exists "analisis read developer" on storage.objects;
create policy "analisis read developer" on storage.objects for select to authenticated
  using (bucket_id = 'analisis' and public.has_team('developer'));
