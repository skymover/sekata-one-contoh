-- Akses Analisis untuk kantor (23 Des 2026): Sales, Bos, Management (baca + isi). Menu developer tetap khusus developer/superuser.
alter table public.profiles drop constraint if exists profiles_teams_check;
alter table public.profiles add constraint profiles_teams_check
  check (teams <@ array['spv', 'design', 'fap', 'sales', 'boss', 'management', 'developer']);

-- Sama dengan canSeeAnalisis() di roles.ts. Akun yang belum mengganti password awal belum bisa membaca apa pun, juga lewat API langsung.
create or replace function public.can_see_analisis() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not must_set_password
                 and teams && array['developer', 'sales', 'boss', 'management']);
$$;
revoke execute on function public.can_see_analisis() from public, anon;
grant execute on function public.can_see_analisis() to authenticated, service_role;

drop policy if exists "analisis read developer" on storage.objects;
drop policy if exists "analisis read" on storage.objects;
create policy "analisis read" on storage.objects for select to authenticated using (bucket_id = 'analisis' and public.can_see_analisis());
drop policy if exists "kelompok developer" on public.analisis_kelompok;
drop policy if exists "kelompok analisis" on public.analisis_kelompok;
create policy "kelompok analisis" on public.analisis_kelompok for all to authenticated
  using (public.can_see_analisis()) with check (public.can_see_analisis());
drop policy if exists "sheet developer read" on public.analisis_sheet;
drop policy if exists "sheet analisis read" on public.analisis_sheet;
create policy "sheet analisis read" on public.analisis_sheet for select to authenticated using (public.can_see_analisis());

-- Satu baris per pertanyaan ke AI: batas harian, biaya, dan bahan memperbaiki jawaban. Hanya server yang menulis, hanya developer yang membaca.
create table if not exists public.ai_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  tanya text not null check (char_length(tanya) <= 2000),
  jawab text check (char_length(jawab) <= 8000),
  langkah jsonb,
  model text,
  token_masuk int,
  token_keluar int,
  ms int,
  dibuat timestamptz not null default now()
);
create index if not exists ai_log_user_idx on public.ai_log (user_id, dibuat desc);
alter table public.ai_log enable row level security;
drop policy if exists "ai developer read" on public.ai_log;
create policy "ai developer read" on public.ai_log for select to authenticated using (public.has_team('developer'));
