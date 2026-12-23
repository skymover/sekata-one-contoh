-- Fase 1 · M3 — diterapkan ke prod 18 Nov 2026 (precheck cocok, PGlite 180/0).
-- 03 · Modul Pipeline sales (pengganti sheet "Reporting 2026 v2", tab Pipeline/Klien/Lists/Mapping).
-- Dasar: /mnt/d/Claude/reporting-analisa/webapp-modul/rencana-modul-pipeline.md §2b–2c, disesuaikan
-- dengan jawaban user 29 Okt (§6) + keputusan 18 Nov:
--   * boss baca SEMUA baris (read-only), FAP baca baris DIPROSES saja (read-only, jawaban user 18 Nov Q1),
--     SPV/Design tidak sama sekali.
--   * Joint ES: RES diedit Raka, VLES diedit Dimas (owner dari sales_pic), laporan tetap "Joint (ES)".
--   * Selama sheet v2 masih dipakai, tabel ini = CERMIN sheet (diisi ulang tiap sync oleh skrip impor
--     service role). Karena itu aturan yang sheet tidak jamin TIDAK dibuat CHECK keras, tapi jadi kolom
--     `cek` di sales_pipeline_calc (sama dengan kolom Cek sheet). Setelah cutover baru diperketat.

-- ---------------------------------------------------------------------------
-- Master
-- ---------------------------------------------------------------------------
create table public.sales_pic (                    -- pengganti hardcode PIC (Lists!B)
  code text primary key check (code ~ '^[A-Z]{2,6}$'),
  series text not null check (series in ('RY', 'VL', 'ES')),   -- seri di Quo No: QUO/KMP-<series>/…
  bucket text not null check (bucket in ('Raka', 'Dimas', 'Joint (ES)')),  -- kolom "Sales" laporan
  owner_id uuid references public.profiles (id) on delete set null,          -- yang boleh edit barisnya
  active boolean not null default true
);
-- seed (owner_id diisi saat Fase 1, butuh UUID profil Raka & Dimas):
insert into public.sales_pic (code, series, bucket) values
  ('RY', 'RY', 'Raka'), ('RES', 'ES', 'Joint (ES)'), ('VAL', 'VL', 'Dimas'), ('VLES', 'ES', 'Joint (ES)');

create table public.sales_consultants (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  created_at timestamptz not null default now()
);

create table public.sales_clients (                -- tab Klien (149 + klien baru dari Pipeline)
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  initial_status text not null default 'New' check (initial_status in ('New', 'Existing')),
  default_client_type text check (default_client_type in ('Designer', 'Contractor', 'End User')),
  default_consultant_id uuid references public.sales_consultants (id) on delete set null,
  default_project_type text check (default_project_type in ('Residential', 'Hotel', 'Commercial', 'Office', 'Showroom')),
  default_termin smallint check (default_termin between 1 and 3),
  peran text,
  notes text,
  from_master boolean not null default true,       -- false = klien baru yang cuma diketik di Pipeline (Klien!L)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales_name_aliases (           -- normalize.py CLIENT_MAP / CONSULTANT_MAP (tab Mapping)
  kind text not null check (kind in ('client', 'consultant', 'interest')),
  alias text not null,
  canonical text,                                  -- null = dibuang (mis. consultant '219cm')
  note text,
  primary key (kind, alias)
);

create table public.sales_import_batches (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,                      -- 'mirror-2026-11-20', 'baseline-2026-10-28'
  source text not null,                            -- 'sheet-v2' | 'accurate' | 'manual'
  snapshot_at timestamptz not null,                -- waktu export sheet (dasar hari_diam saat rekon)
  row_count int,
  sha256 text,                                     -- hash file CSV snapshot
  imported_by uuid references public.profiles (id) on delete set null,
  imported_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Pipeline (1 baris = 1 peluang / penawaran = 1 baris tab Pipeline)
-- ---------------------------------------------------------------------------
create table public.sales_pipeline (
  id uuid primary key default gen_random_uuid(),
  tahap text not null default 'calon_klien'
    check (tahap in ('calon_klien', 'penawaran_terkirim', 'diproses', 'batal_lost')),       -- A
  tgl date not null default ((now() at time zone 'Asia/Jakarta')::date),                     -- B
  pic text not null references public.sales_pic (code),                                     -- C
  client_id uuid not null references public.sales_clients (id),                             -- D
  source text check (source in ('WA', 'Principle', 'Referral', 'Walk-Ins', 'IG', 'Exhibition')),  -- E
  interest text check (interest in ('Custom Design', 'Sincol', 'General Wallpaper', 'Natural Wallpaper',
    'Klinkt', 'Panel', 'Sticker', 'Installation', 'Artwork & Finishing', 'Lainnya')),        -- F
  project_name text,                                                                         -- G
  last_fu date,                                                                              -- H
  catatan text,                                                                              -- I
  quo_no text unique,                                                                        -- J (format dicek di view)
  quo_date date,                                                                             -- K
  quo_value numeric(16, 2) check (quo_value is null or quo_value >= 0),                     -- L (DPP)
  client_status text check (client_status in ('New', 'Existing')),                          -- M override
  client_type text check (client_type in ('Designer', 'Contractor', 'End User')),           -- N override
  consultant_id uuid references public.sales_consultants (id) on delete set null,           -- O override
  project_type text check (project_type in ('Residential', 'Hotel', 'Commercial', 'Office', 'Showroom')),  -- P
  termin smallint check (termin between 1 and 3),                                            -- Q
  company text generated always as (coalesce(
    substring(quo_no from '^QUO/([A-Z]+)-'),
    substring(legacy_id from '^(KMP|SKT|MP)-'))) stored,                                     -- R (dihitung)
  -- S Hari diam, T Cek: dihitung di sales_pipeline_calc_at()
  legacy_id text unique,                                                                     -- U (ID CRM v1)
  nama_asli text,                                                                            -- V
  revisi_dari text references public.sales_pipeline (quo_no) on update cascade deferrable initially deferred,  -- W
  so_date date,                                                                              -- X Tgl SO
  -- tambahan DB
  owner_id uuid references public.profiles (id) on delete set null,   -- diisi trigger dari sales_pic
  project_id uuid references public.projects (id) on delete set null,
  accurate_synced_at timestamptz,
  needs_review boolean not null default false,     -- baris dari sync Accurate yang perlu dilengkapi
  import_batch_id uuid references public.sales_import_batches (id) on delete set null,
  sheet_row int,                                   -- nomor baris di snapshot sheet (rekon baris per baris)
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (revisi_dari is null or quo_no is null or revisi_dari <> quo_no)
);

create table public.sales_followups (
  id uuid primary key default gen_random_uuid(),
  pipeline_id uuid not null references public.sales_pipeline (id) on delete cascade,
  tgl date not null default ((now() at time zone 'Asia/Jakarta')::date),
  kind text not null default 'fu' check (kind in ('fu', 'accurate_sync', 'catatan')),
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.sales_targets (                -- sel kuning Target di Laporan
  year smallint primary key,
  monthly_target numeric(16, 2) not null
);
insert into public.sales_targets (year, monthly_target) values (2026, 670000000);

-- Angka "asli" CRM v1 (tab Rekonsiliasi kolom D/E/J), statis. Dipakai untuk membuktikan rantai
-- v1 → sheet v2 → DB tetap cocok setelah cutover.
create table public.sales_legacy_baseline (
  periode int not null,                            -- YYYYMM bulan Quo Date
  company text not null,
  pic text not null,
  diproses_jml int not null,
  diproses_nilai numeric(16, 2) not null,
  penawaran_jml int not null,
  refreshed_at date not null,                      -- 2026-11-12 = sync terakhir
  primary key (periode, company, pic)
);

create index sales_pipeline_client_idx on public.sales_pipeline (client_id, tgl);
create index sales_pipeline_tahap_idx on public.sales_pipeline (tahap, tgl desc);
create index sales_pipeline_owner_idx on public.sales_pipeline (owner_id);
create index sales_pipeline_revisi_idx on public.sales_pipeline (revisi_dari) where revisi_dari is not null;
create index sales_pipeline_quo_date_idx on public.sales_pipeline (quo_date) where quo_no is not null;
create index sales_pipeline_project_idx on public.sales_pipeline (project_id) where project_id is not null;
create index sales_followups_pipeline_idx on public.sales_followups (pipeline_id, tgl desc);

create trigger sales_pipeline_touch before update on public.sales_pipeline
  for each row execute function public.touch_updated_at();
create trigger sales_clients_touch before update on public.sales_clients
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------------

-- owner dari PIC (bukan dari klien → sales tidak bisa membuat baris atas nama PIC lain),
-- normalisasi Quo No, kunci kolom jejak impor untuk non-admin, batasi revisi_dari ke penawaran
-- milik owner + klien yang sama, tautkan project yang quo_no-nya sama (kalau tepat satu).
-- Service role (impor cermin sheet) dilewatkan: datanya dicek lewat rekonsiliasi.
create or replace function public.sales_pipeline_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hit uuid[];
begin
  -- Pengguna tanpa hak tulis (FAP/boss/SPV/Design) ditolak SEBELUM cek revisi_dari di bawah: trigger ini
  -- security definer dan jalan sebelum WITH CHECK RLS, jadi tanpa ini pesan error-nya bisa dipakai menebak
  -- Quo No / klien baris yang tidak boleh mereka lihat. Update bersarang dari trigger definer lain
  -- (projects_link_sales, sales_followups_sync: cuma project_id / last_fu) dilewatkan.
  if auth.uid() is not null and pg_trigger_depth() = 1 and not public.sales_can_edit() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  new.quo_no := nullif(upper(btrim(coalesce(new.quo_no, ''))), '');
  new.revisi_dari := nullif(upper(btrim(coalesce(new.revisi_dari, ''))), '');
  select owner_id into new.owner_id from public.sales_pic where code = new.pic;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  elsif tg_op = 'UPDATE' then
    new.created_by := old.created_by;
  end if;

  if auth.uid() is not null and not public.is_admin() then
    -- jejak impor/sync hanya dari skrip (service role) atau admin
    if tg_op = 'INSERT' then
      new.legacy_id := null;
      new.nama_asli := null;
      new.import_batch_id := null;
      new.sheet_row := null;
      new.accurate_synced_at := null;
    else
      new.legacy_id := old.legacy_id;
      new.nama_asli := old.nama_asli;
      new.import_batch_id := old.import_batch_id;
      new.sheet_row := old.sheet_row;
      new.accurate_synced_at := old.accurate_synced_at;
    end if;
    -- revisi hanya untuk penawaran sendiri: baris revisi wajib punya Quo No, yang direvisi harus milik
    -- owner + klien yang sama, dan tidak boleh saling merujuk (A→B, B→A).
    if new.revisi_dari is not null
       and (tg_op = 'INSERT' or new.revisi_dari is distinct from old.revisi_dari) then
      if new.quo_no is null then
        raise exception 'revisi_dari butuh Quo No di baris revisi' using errcode = '23514';
      end if;
      if not exists (select 1 from public.sales_pipeline r
                      where r.quo_no = new.revisi_dari and r.owner_id = new.owner_id
                        and r.client_id = new.client_id
                        and r.revisi_dari is distinct from new.quo_no) then
        raise exception 'revisi_dari harus penawaran milik PIC & klien yang sama' using errcode = '42501';
      end if;
    end if;
  end if;

  -- Quo No dikoreksi tanpa memilih project manual → tautan lama dilepas lalu dicari ulang
  if tg_op = 'UPDATE' and new.quo_no is distinct from old.quo_no
     and new.project_id is not distinct from old.project_id then
    new.project_id := null;
  end if;
  if new.project_id is null and new.quo_no is not null then
    select array_agg(p.id) into hit
      from public.projects p
     where new.quo_no = any (select upper(btrim(x)) from unnest(string_to_array(coalesce(p.quo_no, ''), ',')) x);
    if cardinality(hit) = 1 then
      new.project_id := hit[1];
    end if;
  end if;
  return new;
end;
$$;

create trigger sales_pipeline_guard before insert or update on public.sales_pipeline
  for each row execute function public.sales_pipeline_guard();

-- FU baru menggeser last_fu (ini yang membuka lagi baris yang auto-close > 45 hari).
create or replace function public.sales_followups_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'fu' then
    update public.sales_pipeline
       set last_fu = greatest(coalesce(last_fu, new.tgl), new.tgl)
     where id = new.pipeline_id;
  end if;
  return null;
end;
$$;

create trigger sales_followups_sync after insert on public.sales_followups
  for each row execute function public.sales_followups_sync();
-- Catatan: FU yang dikoreksi/dihapus TIDAK menurunkan last_fu (last_fu juga bisa diisi langsung, mis. dari
-- sheet). Koreksi last_fu dilakukan admin langsung di baris pipeline.

create or replace function public.sales_followups_owner()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger sales_followups_owner before insert on public.sales_followups
  for each row execute function public.sales_followups_owner();

-- Project baru/diubah dengan quo_no → isi sales_pipeline.project_id yang masih kosong.
-- Kolom projects tidak diubah (projects bisa dibaca semua orang, nilai penawaran tidak boleh ke sana).
create or replace function public.projects_link_sales()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.quo_no is not null then
    update public.sales_pipeline sp
       set project_id = new.id
     where sp.project_id is null
       and sp.quo_no = any (select upper(btrim(x)) from unnest(string_to_array(new.quo_no, ',')) x)
       and (select count(*) from public.projects p
             where sp.quo_no = any (select upper(btrim(y)) from unnest(string_to_array(coalesce(p.quo_no, ''), ',')) y)) = 1;
  end if;
  return null;
end;
$$;

create trigger projects_link_sales after insert or update of quo_no on public.projects
  for each row execute function public.projects_link_sales();

-- ---------------------------------------------------------------------------
-- RLS
-- | tabel                      | admin | sales                          | boss | fap                  | spv / design |
-- | sales_pipeline             | CRUD  | baca semua; tulis owner_id=uid | baca | baca baris Diproses  | —            |
-- | sales_followups            | CRUD  | baca; tambah di baris miliknya | baca | baca FU baris Diproses | —          |
-- | sales_clients              | CRUD  | baca + tambah                  | baca | baca klien yg punya baris Diproses | — |
-- | sales_consultants          | CRUD  | baca + tambah                  | baca | baca                 | —            |
-- | sales_pic, sales_targets   | CRUD  | baca                           | baca | baca                 | —            |
-- | aliases, batches, baseline | CRUD  | —                              | —    | —                    | —            |
-- Selama fase cermin, tulis dari UI dimatikan di level aplikasi (bukan RLS) supaya sheet tetap sumber.
-- ---------------------------------------------------------------------------
alter table public.sales_pic enable row level security;
alter table public.sales_consultants enable row level security;
alter table public.sales_clients enable row level security;
alter table public.sales_name_aliases enable row level security;
alter table public.sales_import_batches enable row level security;
alter table public.sales_pipeline enable row level security;
alter table public.sales_followups enable row level security;
alter table public.sales_targets enable row level security;
alter table public.sales_legacy_baseline enable row level security;

-- baca: master (PIC, consultant, target) untuk admin/sales/fap/boss
create policy "pic read" on public.sales_pic for select to authenticated using (public.can_see_quote_value());
create policy "consultants read" on public.sales_consultants for select to authenticated using (public.can_see_quote_value());
create policy "targets read" on public.sales_targets for select to authenticated using (public.can_see_quote_value());
-- baca baris: admin/sales/boss SEMUA; FAP hanya baris Diproses (jawaban user 18 Nov Q1, untuk tagihan).
-- Status efektif 'Diproses' ⇔ tahap = 'diproses' (lihat draft 04), jadi cukup filter kolom tahap.
-- FU dan klien ikut dipersempit, kalau tidak catatan FU / nama calon klien bocor ke FAP lewat tabel lain.
create policy "pipeline read" on public.sales_pipeline for select to authenticated
  using (public.can_read_pipeline_all());
create policy "pipeline read fap" on public.sales_pipeline for select to authenticated
  using (public.has_team('fap') and tahap = 'diproses');
create policy "followups read" on public.sales_followups for select to authenticated
  using (public.can_read_pipeline_all()
         or (public.has_team('fap')
             and exists (select 1 from public.sales_pipeline p where p.id = pipeline_id and p.tahap = 'diproses')));
create policy "clients read" on public.sales_clients for select to authenticated
  using (public.can_read_pipeline_all()
         or (public.has_team('fap')
             and exists (select 1 from public.sales_pipeline p where p.client_id = sales_clients.id and p.tahap = 'diproses')));

-- admin semua
create policy "pic admin" on public.sales_pic for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "consultants admin" on public.sales_consultants for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "clients admin" on public.sales_clients for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "aliases admin" on public.sales_name_aliases for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "batches admin" on public.sales_import_batches for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "pipeline admin" on public.sales_pipeline for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "followups admin" on public.sales_followups for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "targets admin" on public.sales_targets for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "baseline admin" on public.sales_legacy_baseline for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- sales: tambah klien/consultant; tulis baris pipeline miliknya (owner_id diisi trigger dari PIC,
-- WITH CHECK dievaluasi SETELAH trigger BEFORE, jadi PIC orang lain otomatis ditolak). Tanpa DELETE.
create policy "consultants sales insert" on public.sales_consultants for insert to authenticated
  with check (public.has_team('sales'));
create policy "clients sales insert" on public.sales_clients for insert to authenticated
  with check (public.has_team('sales'));
create policy "pipeline sales insert" on public.sales_pipeline for insert to authenticated
  with check (public.has_team('sales') and owner_id = auth.uid());
create policy "pipeline sales update" on public.sales_pipeline for update to authenticated
  using (public.has_team('sales') and owner_id = auth.uid())
  with check (public.has_team('sales') and owner_id = auth.uid());
create policy "followups sales insert" on public.sales_followups for insert to authenticated
  with check (public.has_team('sales') and created_by = auth.uid()
              and exists (select 1 from public.sales_pipeline p where p.id = pipeline_id and p.owner_id = auth.uid()));
