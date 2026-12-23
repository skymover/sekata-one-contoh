-- Fase 1 M0 (diterapkan ke prod 18 Nov 2026, runbook docs/integrasi/M0.md). Sebelumnya draft_20261118_00_roles_helpers.sql.
-- 00 · Peran "boss" + fungsi akses bersama untuk modul baru (Survey, Katalog, Pipeline, Agent).

-- Tim baru "boss": baca semua, read-only. Toggle-nya otomatis muncul di /admin/users begitu "boss"
-- ditambah ke TEAMS di src/lib/roles.ts. Nama constraint = nama default dari ADD COLUMN ... CHECK
-- di 20261026030000_teams_billing_spv.sql (cek dulu di prod: \d public.profiles).
alter table public.profiles drop constraint if exists profiles_teams_check;
alter table public.profiles add constraint profiles_teams_check
  check (teams <@ array['spv', 'design', 'fap', 'sales', 'boss']);

-- Catatan: has_team() versi SQL TIDAK otomatis true untuk admin (beda dengan hasTeam() di roles.ts),
-- jadi semua fungsi di bawah menyebut is_admin() secara eksplisit.

-- Boleh melihat NILAI penawaran (quo_value) + master pipeline (PIC, consultant, target). Keputusan user
-- 29 Okt: FAP boleh, boss boleh (read-only), SPV & Design tidak. Untuk BARIS pipeline FAP dipersempit ke
-- Diproses (18 Nov Q1) → pakai can_read_pipeline_all() + policy FAP terpisah, bukan fungsi ini.
create or replace function public.can_see_quote_value()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.has_team('sales') or public.has_team('fap') or public.has_team('boss');
$$;

-- Boleh membaca SEMUA baris pipeline + laporan/rekon agregat. Jawaban user 18 Nov Q1: FAP cuma lihat
-- baris Diproses (policy terpisah di draft 03), jadi FAP TIDAK termasuk di sini. Boss tetap baca semua.
create or replace function public.can_read_pipeline_all()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.has_team('sales') or public.has_team('boss');
$$;

-- Boleh menulis data pipeline (dibatasi lagi per baris: owner_id = auth.uid(), lihat draft 03).
create or replace function public.sales_can_edit()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.has_team('sales');
$$;

-- Boleh mengisi / mengubah survey lapangan miliknya.
create or replace function public.can_write_survey()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.has_team('spv') or public.has_team('sales');
$$;

revoke execute on function public.can_see_quote_value() from public, anon;
revoke execute on function public.can_read_pipeline_all() from public, anon;
revoke execute on function public.sales_can_edit() from public, anon;
revoke execute on function public.can_write_survey() from public, anon;
grant execute on function public.can_see_quote_value() to authenticated, service_role;
grant execute on function public.can_read_pipeline_all() to authenticated, service_role;
grant execute on function public.sales_can_edit() to authenticated, service_role;
grant execute on function public.can_write_survey() to authenticated, service_role;

-- Akun yang CUMA punya tim boss = read-only (sama dengan isReadOnly() di roles.ts). Boss + tim lain ikut hak tim itu.
create or replace function public.is_read_only()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not public.is_admin() and exists (
    select 1 from public.profiles
     where id = auth.uid() and cardinality(teams) > 0 and teams <@ array['boss']
  );
$$;
revoke execute on function public.is_read_only() from public, anon;
grant execute on function public.is_read_only() to authenticated, service_role;

-- M0 (user 18 Nov "benerin"): policy foto lama mengizinkan SEMUA user login menulis lewat API langsung.
-- Akun read-only (boss) ditolak di tabel photos dan di upload storage. Tim lain tidak berubah.
drop policy if exists "photos insert own" on public.photos;
create policy "photos insert own" on public.photos for insert to authenticated
  with check (uploaded_by = auth.uid() and not is_public and not public.is_read_only());
drop policy if exists "photos bucket upload" on storage.objects;
create policy "photos bucket upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and not public.is_read_only());
