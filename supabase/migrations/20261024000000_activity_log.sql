-- Log aktivitas: halaman yang dibuka + heartbeat tiap ±60 detik selama tab aktif.
-- Durasi sesi = selisih event pertama dan terakhir per session_key (satu per tab).

create table public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_key uuid not null,
  event text not null check (event in ('page_view', 'heartbeat')),
  path text not null check (char_length(path) <= 300),
  created_at timestamptz not null default now()
);

create index activity_log_created_idx on public.activity_log (created_at desc);
create index activity_log_session_idx on public.activity_log (session_key, created_at);
create index activity_log_user_idx on public.activity_log (user_id, created_at desc);

alter table public.activity_log enable row level security;

create policy "activity insert own" on public.activity_log for insert to authenticated
  with check (user_id = auth.uid());
create policy "activity admin read" on public.activity_log for select to authenticated
  using (public.is_admin());
create policy "activity admin delete" on public.activity_log for delete to authenticated
  using (public.is_admin());

-- Ringkasan per sesi (mengikuti RLS pemanggil, jadi hanya admin yang melihat isinya)
create view public.activity_sessions with (security_invoker = true) as
select
  session_key,
  user_id,
  min(created_at) as started_at,
  max(created_at) as last_seen_at,
  count(*) filter (where event = 'page_view') as page_views
from public.activity_log
group by session_key, user_id;
