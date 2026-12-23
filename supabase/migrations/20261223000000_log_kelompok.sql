-- Log ringkas (22 Des 2026): satu baris per sesi login + satu baris per simpan/ubah/hapus. Tidak mencatat halaman yang dibuka.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  jenis text not null check (jenis in ('sesi', 'simpan', 'ubah', 'hapus')),
  catatan text check (char_length(catatan) <= 200),
  created_at timestamptz not null default now(),
  -- Khusus jenis 'sesi':
  last_seen_at timestamptz,
  logout_at timestamptz
);
create index if not exists audit_log_created_idx on public.audit_log (created_at desc);
alter table public.audit_log enable row level security;
-- Hanya server (service role) yang menulis, supaya log tidak bisa dipalsukan atau dihapus user.
drop policy if exists "audit admin read" on public.audit_log;
create policy "audit admin read" on public.audit_log for select to authenticated using (public.is_admin());

-- Kelompok QUO yang dikonfirmasi user di halaman Analisis (dulu database artifact Claude).
create table if not exists public.analisis_kelompok (
  id text primary key check (id ~ '^[A-Za-z0-9_.:~@+-]{1,160}$'),
  label text not null check (char_length(label) <= 60),
  quos text[] not null check (cardinality(quos) between 1 and 200),
  nama text not null default '' check (char_length(nama) <= 160),
  diubah text not null default '' check (char_length(diubah) <= 40)
);
alter table public.analisis_kelompok enable row level security;
drop policy if exists "kelompok developer" on public.analisis_kelompok;
create policy "kelompok developer" on public.analisis_kelompok for all to authenticated
  using (public.has_team('developer')) with check (public.has_team('developer'));
