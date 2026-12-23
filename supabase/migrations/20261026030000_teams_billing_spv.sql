-- Multi-role per tim (role 'admin' tetap superuser), tagihan, dan SPV penanggung jawab project.

-- Tim: spv / design / fap / sales. Satu orang boleh lebih dari satu.
alter table public.profiles
  add column teams text[] not null default '{}'
    check (teams <@ array['spv', 'design', 'fap', 'sales']);
update public.profiles set teams = '{spv}' where role = 'spv';

create or replace function public.has_team(t text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and t = any (teams));
$$;

-- User biasa tidak boleh mengubah role/tim sendiri.
drop policy "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select role from public.profiles where id = auth.uid())
    and teams = (select teams from public.profiles where id = auth.uid())
  );

-- Sales memantau project sampai selesai: boleh buat & ubah data project.
create policy "projects sales insert" on public.projects for insert to authenticated
  with check (public.has_team('sales'));
create policy "projects sales update" on public.projects for update to authenticated
  using (public.has_team('sales')) with check (public.has_team('sales'));

-- SPV penanggung jawab, dan status tagihan terakhir.
alter table public.projects
  add column spv_ids uuid[] not null default '{}',
  add column billing text check (billing in ('belum', 'invoice', 'sebagian', 'lunas'));

alter table public.status_updates
  add column billing text check (billing in ('belum', 'invoice', 'sebagian', 'lunas'));

create or replace function public.apply_status_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.projects
     set status = coalesce(new.status, status),
         progress = coalesce(new.progress, progress),
         stage = coalesce(new.stage, stage),
         eta = case when new.stage is null then eta else new.eta end,
         billing = coalesce(new.billing, billing)
   where id = new.project_id;
  return new;
end;
$$;

-- Akun baru: tim dari metadata (default SPV).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role, teams)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case
      when not exists (select 1 from public.profiles) then 'admin'::public.user_role
      else coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'spv')
    end,
    coalesce(
      (select array_agg(t) from jsonb_array_elements_text(new.raw_user_meta_data -> 'teams') t),
      '{spv}'
    )
  );
  return new;
end;
$$;
