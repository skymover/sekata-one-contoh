-- Flag isian salah: superuser menandai update/foto, pengisinya dapat "perlu diperbaiki".
create table public.flags (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  target_type text not null check (target_type in ('update', 'photo')),
  target_id uuid not null,
  reason text not null,
  assignee uuid references public.profiles (id) on delete set null,  -- pengisi yang harus memperbaiki
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index flags_open_idx on public.flags (assignee) where resolved_at is null;
create index flags_target_idx on public.flags (target_id);

alter table public.flags enable row level security;
create policy "flags read" on public.flags for select to authenticated using (true);
create policy "flags admin" on public.flags for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- Pengisi boleh menandai flag miliknya sudah diperbaiki.
create policy "flags resolve own" on public.flags for update to authenticated
  using (assignee = auth.uid()) with check (assignee = auth.uid());
