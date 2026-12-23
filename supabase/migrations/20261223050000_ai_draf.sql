-- Draft dokumen Accurate yang disusun AI. Baru dikirim sesudah user menekan tombol. Hanya server (service role) yang bisa membaca/menulis.
create table if not exists public.ai_draf (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  jenis text not null check (jenis in ('quo', 'so', 'ro')),
  isi jsonb not null,
  status text not null default 'menunggu' check (status in ('menunggu', 'proses', 'dibuat', 'cek')),
  nomor text,
  accurate_id bigint,
  hasil jsonb
);
alter table public.ai_draf enable row level security;
revoke all on public.ai_draf from anon, authenticated;
create index if not exists ai_draf_user on public.ai_draf (user_id, dibuat desc);

-- Antrean PDF / cetak kertas, dikerjakan PC kantor .111 (scripts/cetak_antre.py di accurate-analisa).
create table if not exists public.ai_cetak (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  nomor text not null,
  kertas boolean not null default false,
  status text not null default 'antre' check (status in ('antre', 'proses', 'selesai', 'gagal')),
  pesan text,
  file text
);
alter table public.ai_cetak enable row level security;
revoke all on public.ai_cetak from anon, authenticated;
create index if not exists ai_cetak_antre on public.ai_cetak (dibuat) where status = 'antre';

-- PDF dokumen: bucket sendiri tanpa policy, jadi hanya server yang bisa membacanya (bucket analisis bisa dibaca semua akun Sales).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('ai-pdf', 'ai-pdf', false, 10485760, array['application/pdf']) on conflict (id) do nothing;
