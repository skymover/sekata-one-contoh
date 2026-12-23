-- Halaman Operational (kiriman katalog, sampel, dll.). Akses: tim operational, Owner, Management, developer.
alter table public.profiles drop constraint if exists profiles_teams_check;
alter table public.profiles add constraint profiles_teams_check
  check (teams <@ array['spv', 'design', 'fap', 'sales', 'boss', 'management', 'operational', 'developer']);

create or replace function public.can_see_operasional() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not must_set_password
                 and teams && array['developer', 'operational', 'boss', 'management']);
$$;
revoke execute on function public.can_see_operasional() from public, anon;
grant execute on function public.can_see_operasional() to authenticated, service_role;

create table if not exists public.kiriman (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null default (now() at time zone 'Asia/Jakarta')::date,
  -- [{ "nama": "Katalog Sincol Vol 4", "jumlah": 1 }]
  barang jsonb not null check (jsonb_typeof(barang) = 'array' and jsonb_array_length(barang) between 1 and 30),
  penerima text not null check (char_length(penerima) between 1 and 150),
  alamat text not null default '' check (char_length(alamat) <= 400),
  diminta_oleh text not null default '' check (char_length(diminta_oleh) <= 80),
  cara_kirim text not null default '' check (char_length(cara_kirim) <= 80),
  no_resi text not null default '' check (char_length(no_resi) <= 80),
  keputusan text not null default 'belum' check (keputusan in ('belum', 'dipinjam', 'diberikan')),
  rencana_kembali date,
  kembali date,
  catatan text not null default '' check (char_length(catatan) <= 1000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists kiriman_tanggal on public.kiriman (tanggal desc, created_at desc);
drop trigger if exists kiriman_touch on public.kiriman;
create trigger kiriman_touch before update on public.kiriman for each row execute function public.touch_updated_at();
alter table public.kiriman enable row level security;
revoke all on public.kiriman from anon;
grant select, insert, update, delete on public.kiriman to authenticated;
drop policy if exists "kiriman operasional" on public.kiriman;
create policy "kiriman operasional" on public.kiriman for all to authenticated
  using (public.can_see_operasional()) with check (public.can_see_operasional());
