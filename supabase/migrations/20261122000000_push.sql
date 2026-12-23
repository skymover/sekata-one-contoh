-- Diterapkan ke prod 22 Nov 2026 (dry-run dalam transaksi rollback OK).
-- Push notifikasi Hub (PWA). Event (keputusan user 22 Nov 2026): survey baru, foto/update di-flag,
-- tiap update status project, project diam 5 hari. Kirim dari server (web-push + VAPID) memakai admin client;
-- browser hanya mengelola langganan & pilihan miliknya sendiri.

-- Satu baris per perangkat/browser yang mengizinkan notifikasi.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null check (btrim(p256dh) <> ''),
  auth text not null check (btrim(auth) <> ''),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);

alter table public.push_subscriptions enable row level security;
create policy "push subs own read" on public.push_subscriptions for select to authenticated
  using (profile_id = auth.uid());
create policy "push subs own insert" on public.push_subscriptions for insert to authenticated
  with check (profile_id = auth.uid());
create policy "push subs own delete" on public.push_subscriptions for delete to authenticated
  using (profile_id = auth.uid());

-- Pilihan event per orang. Tidak ada baris / kolom null = default sesuai tim (src/lib/push-events.ts).
create table public.notif_prefs (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  survey_baru boolean,
  flag boolean,
  update_status boolean,
  project_idle boolean,
  updated_at timestamptz not null default now()
);

alter table public.notif_prefs enable row level security;
create policy "notif prefs own read" on public.notif_prefs for select to authenticated
  using (profile_id = auth.uid());
create policy "notif prefs own insert" on public.notif_prefs for insert to authenticated
  with check (profile_id = auth.uid());
create policy "notif prefs own update" on public.notif_prefs for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- Project diam: satu notifikasi per periode diam (kunci = project + waktu aktivitas terakhir).
-- Hanya ditulis cron (admin client); tanpa policy = tertutup untuk browser.
create table public.push_idle_log (
  project_id uuid not null references public.projects (id) on delete cascade,
  last_activity_at timestamptz not null,
  notified_at timestamptz not null default now(),
  primary key (project_id, last_activity_at)
);
alter table public.push_idle_log enable row level security;

-- Aktivitas terakhir per project (update apa pun) untuk cron project diam. Hanya server (service role).
create or replace function public.project_last_activity()
returns table (project_id uuid, last_at timestamptz)
language sql stable security invoker set search_path = public as $$
  select su.project_id, max(su.created_at) from public.status_updates su group by su.project_id
$$;
revoke execute on function public.project_last_activity() from public, anon, authenticated;
grant execute on function public.project_last_activity() to service_role;
