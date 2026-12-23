-- Webapp Sekata: skema awal (MVP internal)
-- Setiap data yang nantinya bisa tampil publik punya kolom versi publik
-- (public_title, city, is_public). Kolom internal: client_name, address, notes.

-- ---------------------------------------------------------------------------
-- Tipe
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('admin', 'spv');
create type public.project_status as enum ('pending', 'ongoing', 'done');

-- ---------------------------------------------------------------------------
-- Profil pengguna (1:1 dengan auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.user_role not null default 'spv',
  created_at timestamptz not null default now()
);

-- User pertama yang dibuat otomatis jadi admin, sisanya SPV.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case
      when not exists (select 1 from public.profiles) then 'admin'::public.user_role
      else coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'spv')
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- Tag jenis desain
-- ---------------------------------------------------------------------------
create table public.design_tags (
  slug text primary key,
  label text not null,
  sort int not null default 0
);

insert into public.design_tags (slug, label, sort) values
  ('chinoiserie', 'Chinoiserie', 10),
  ('watercolor', 'Watercolor', 20),
  ('kids', 'Kids', 30),
  ('abstract', 'Abstract', 40),
  ('floral', 'Floral', 50),
  ('botanical', 'Botanical / Tropical', 60),
  ('geometric', 'Geometric', 70),
  ('damask', 'Damask / Klasik', 80),
  ('landscape', 'Landscape / Pemandangan', 90),
  ('marble', 'Marble / Stone', 100),
  ('texture', 'Tekstur / Polos', 110),
  ('vintage', 'Vintage', 120),
  ('minimalist', 'Minimalis', 130),
  ('custom', 'Custom / Logo', 140);

-- ---------------------------------------------------------------------------
-- Project
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,                       -- nama internal
  client_name text,                         -- INTERNAL
  address text,                             -- INTERNAL
  notes text,                               -- INTERNAL
  public_title text,                        -- versi publik, mis. "Restoran di Jakarta Selatan"
  city text,                                -- publik
  lat double precision,
  lng double precision,
  status public.project_status not null default 'ongoing',
  progress smallint not null default 0 check (progress between 0 and 100),
  quo_no text,
  ro_no text,
  install_date date,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_touch
  before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Foto instalasi
-- ---------------------------------------------------------------------------
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  path text not null,                       -- storage: photos/<project>/<id>.jpg
  thumb_path text not null,                 -- storage: photos/<project>/<id>_thumb.jpg
  width int,
  height int,
  taken_at timestamptz,                     -- dari EXIF kalau ada
  lat double precision,                     -- dari EXIF kalau ada
  lng double precision,
  tags text[] not null default '{}',        -- tag final (sudah dikoreksi)
  ai_tags text[] not null default '{}',     -- saran AI
  ai_status text not null default 'pending' check (ai_status in ('pending', 'done', 'error', 'skipped')),
  tags_reviewed boolean not null default false,
  caption text,
  is_public boolean not null default false,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Simpan saran AI. suggested = null berarti gagal. Kalau foto belum direview,
-- saran langsung jadi tag sementara supaya galeri tidak kosong.
create or replace function public.set_ai_tags(photo_id uuid, suggested text[], suggested_caption text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  update public.photos
     set ai_tags = coalesce(suggested, ai_tags),
         ai_status = case when suggested is null then 'error' else 'done' end,
         tags = case when not tags_reviewed and suggested is not null then suggested else tags end,
         caption = case when caption is null then suggested_caption else caption end
   where id = photo_id;
end;
$$;

-- Project belum punya titik peta? Pakai GPS dari foto pertama yang ada lokasinya.
create or replace function public.fill_project_location()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.lat is not null and new.lng is not null then
    update public.projects
       set lat = new.lat, lng = new.lng
     where id = new.project_id and lat is null;
  end if;
  return new;
end;
$$;

create trigger photos_fill_location
  after insert on public.photos
  for each row execute function public.fill_project_location();

create index photos_project_idx on public.photos (project_id, created_at desc);
create index photos_tags_idx on public.photos using gin (tags);
create index photos_review_idx on public.photos (tags_reviewed) where not tags_reviewed;

-- ---------------------------------------------------------------------------
-- Update status (log live update dari lapangan)
-- ---------------------------------------------------------------------------
create table public.status_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  status public.project_status,
  progress smallint check (progress between 0 and 100),
  note text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index status_updates_project_idx on public.status_updates (project_id, created_at desc);

-- Update status sekaligus menggeser status/progress project
create or replace function public.apply_status_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.projects
     set status = coalesce(new.status, status),
         progress = coalesce(new.progress, progress)
   where id = new.project_id;
  return new;
end;
$$;

create trigger status_updates_apply
  after insert on public.status_updates
  for each row execute function public.apply_status_update();

-- ---------------------------------------------------------------------------
-- RLS: semua user login boleh baca; SPV boleh upload foto & kirim update;
-- admin boleh semuanya.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.design_tags enable row level security;
alter table public.projects enable row level security;
alter table public.photos enable row level security;
alter table public.status_updates enable row level security;

create policy "profiles read" on public.profiles for select to authenticated using (true);
create policy "profiles self update" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));
create policy "profiles admin" on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "tags read" on public.design_tags for select to authenticated using (true);
create policy "tags admin" on public.design_tags for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "projects read" on public.projects for select to authenticated using (true);
create policy "projects admin" on public.projects for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "photos read" on public.photos for select to authenticated using (true);
create policy "photos insert own" on public.photos for insert to authenticated
  with check (uploaded_by = auth.uid());
create policy "photos admin" on public.photos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "updates read" on public.status_updates for select to authenticated using (true);
create policy "updates insert own" on public.status_updates for insert to authenticated
  with check (created_by = auth.uid());
create policy "updates admin" on public.status_updates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage: bucket privat "photos"
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/webp', 'image/png']);

create policy "photos bucket read" on storage.objects for select to authenticated
  using (bucket_id = 'photos');
create policy "photos bucket upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos');
create policy "photos bucket admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Realtime untuk papan status
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.projects, public.status_updates, public.photos;
