-- Fase 1 · M4 — diterapkan ke prod 19 Nov 2026 (precheck cocok, PGlite 180/0).
-- 05 · Asisten AI (placeholder nama: "Sekata AI") lewat /api/agent.
-- Identitas = akun webapp (profiles). Channel chat (Telegram/Discord/WA) BELUM diputuskan user,
-- jadi tabel channel dibuat generik. Panel chat di webapp tidak butuh baris di sini (sesi login).

create table public.profile_channels (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  channel text not null check (channel in ('telegram', 'discord', 'whatsapp')),
  external_id text not null check (btrim(external_id) <> ''),   -- user id dari platform (bukan username)
  verified_at timestamptz,                         -- null = belum diverifikasi (kode sekali pakai dari webapp)
  created_at timestamptz not null default now(),
  unique (channel, external_id),
  unique (profile_id, channel)
);

-- Token pribadi untuk klien MCP (Fase 2–3 prototype: Claude Code milik Raka memanggil /api/agent).
-- Token acak ditampilkan sekali; yang disimpan sha256-nya. Server memetakan token → profile lalu
-- menjalankan tool SEBAGAI user itu (lihat FASE0.md §7). Dibuat/dicabut lewat halaman /akun (server).
create table public.agent_tokens (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  token_sha256 text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  label text not null,                             -- "Claude Code laptop Raka"
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

-- Jejak setiap pemanggilan tool. args disimpan setelah disensor (tanpa isi chat mentah / token).
create table public.agent_audit_log (
  id bigint generated always as identity primary key,
  profile_id uuid references public.profiles (id) on delete set null,
  channel text not null check (channel in ('webapp', 'telegram', 'discord', 'whatsapp', 'cli')),
  tool text not null,
  args jsonb not null default '{}',
  status text not null check (status in ('ok', 'denied', 'error', 'pending_confirm', 'confirmed', 'cancelled')),
  result_summary text check (char_length(result_summary) <= 500),
  request_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index agent_audit_profile_idx on public.agent_audit_log (profile_id, created_at desc);
create index agent_audit_created_idx on public.agent_audit_log (created_at desc);

alter table public.agent_tokens enable row level security;
alter table public.profile_channels enable row level security;
alter table public.agent_audit_log enable row level security;

-- Channel: admin kelola; user lihat miliknya sendiri. Penautan dilakukan server (service role)
-- setelah verifikasi kode, jadi tidak ada policy insert untuk user.
create policy "channels admin" on public.profile_channels for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "channels read own" on public.profile_channels for select to authenticated
  using (profile_id = auth.uid());

-- Token: user lihat miliknya; buat & cabut lewat server action (service role). Admin semua.
create policy "agent tokens admin" on public.agent_tokens for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "agent tokens read own" on public.agent_tokens for select to authenticated
  using (profile_id = auth.uid());

-- Audit: hanya admin yang baca; insert hanya dari server (service role, tanpa policy insert).
create policy "agent audit admin read" on public.agent_audit_log for select to authenticated
  using (public.is_admin());
