-- Fase 1 M1 (diterapkan ke prod 18 Nov 2026). Sebelumnya draft_20261118_01_survey.sql.
-- 01 · Modul Survey lapangan (pengganti artifact "Form Survey Lapangan", db `surveys`).
-- Satu survey = satu kunjungan; bidang dipecah ke tabel sendiri supaya bisa di-query (m², tinggi > 3 m).
-- Spare & m² DIHITUNG ULANG oleh trigger (sumber kebenaran = rumus yang sama dengan src/lib/bidang.ts),
-- jadi nilai kiriman klien/skrip impor tidak pernah dipercaya.

-- ---------------------------------------------------------------------------
-- Rumus spare (port SQL dari src/lib/bidang.ts spareCm / ceil2). Paritas dites di PGlite.
--   spare: +6..10 cm, kelipatan 5, maks +10; kalau lewat, turun 5 dan tandai kurang.
--   m²   : ceil(L × T / 100) / 100  (L, T dalam cm hasil spare; = ceil2(L*T/10000))
-- ---------------------------------------------------------------------------
create or replace function public.bidang_spare_cm(x numeric)
returns int
language sql
immutable
set search_path = public
as $$
  select case
    when x is null or x <= 0 then 0
    when ceil((x + 6) / 5) * 5 - x > 10 then (ceil((x + 6) / 5) * 5 - 5)::int
    else (ceil((x + 6) / 5) * 5)::int
  end;
$$;

create or replace function public.bidang_spare_kurang(x numeric)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(x > 0 and ceil((x + 6) / 5) * 5 - x > 10, false);
$$;

create or replace function public.bidang_m2(spare_l int, spare_t int)
returns numeric
language sql
immutable
set search_path = public
as $$
  select case when coalesce(spare_l, 0) > 0 and coalesce(spare_t, 0) > 0
              then ceil(spare_l::numeric * spare_t / 100) / 100
              else 0 end;
$$;

-- ---------------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------------
create table public.surveys (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                          -- doc id artifact, mis. "s-20261117-ab12" / "s-contoh-001"
  project_id uuid references public.projects (id) on delete set null,  -- boleh kosong: survey sebelum project ada
  status text not null default 'baru' check (status in ('baru', 'dibaca', 'quo')),
  quo_no text,                                    -- artifact `nomorQuo` ("" → null)
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date),
  spv_id uuid references public.profiles (id) on delete set null,
  spv_nama text not null default '',              -- nama yang diketik (artifact `spvNama`)
  proyek text not null check (btrim(proyek) <> ''),  -- nama klien/proyek seperti diketik SPV
  consultant text,
  lokasi text,
  akses_lantai text,
  akses_lift text check (akses_lift is null or akses_lift in
    ('Ada lift barang', 'Lift penumpang saja', 'Tidak ada lift (tangga)', 'Lantai dasar')),  -- "" (Belum dicek) → null
  akses_jam_kerja text,
  catatan_umum text,
  jumlah_bidang int not null default 0,           -- diisi trigger dari survey_bidang
  total_m2 numeric(10, 2) not null default 0,     -- diisi trigger dari survey_bidang
  is_contoh boolean not null default false,       -- artifact `contoh`
  read_at timestamptz,                            -- kapan ditandai "dibaca"
  read_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.survey_bidang (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys (id) on delete cascade,
  urut smallint not null check (urut >= 1),
  legacy_id text,                                 -- id bidang di artifact (mis. "cx1")
  nama text not null default 'Bidang' check (btrim(nama) <> ''),
  lebar_cm numeric(8, 2) not null check (lebar_cm >= 0),   -- ukuran lapangan (desimal boleh)
  tinggi_cm numeric(8, 2) not null check (tinggi_cm >= 0),
  sisi smallint not null default 1 check (sisi between 1 and 99),
  kondisi text[] not null default '{}'
    check (kondisi <@ array['Plester halus', 'Perlu dempul', 'Ada wallpaper lama', 'Lembab', 'Lainnya']),
  kondisi_lain text,
  tinggi_lebih_3m boolean not null default false, -- → baris "Instalasi bidang tinggi" di QUO
  catatan text,
  -- dihitung trigger (jangan diisi manual):
  spare_lebar_cm int not null default 0,
  spare_tinggi_cm int not null default 0,
  spare_kurang boolean not null default false,
  m2_per_sisi numeric(10, 2) not null default 0,
  m2_total numeric(10, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (survey_id, urut) deferrable initially deferred,   -- urutan boleh ditukar dalam satu transaksi
  check (m2_total = m2_per_sisi * sisi)
);

-- Foto per bidang. Bukan di tabel photos karena photos.project_id NOT NULL dan foto survey bisa ada
-- sebelum project dibuat. Storage: bucket "photos", path surveys/<survey_id>/<id>.jpg (+ _thumb).
-- Saat survey ditautkan ke project, server action boleh menyalin barisnya ke photos (kategori 'bidang').
create table public.survey_photos (
  id uuid primary key default gen_random_uuid(),
  bidang_id uuid not null references public.survey_bidang (id) on delete cascade,
  path text not null,
  thumb_path text,
  width int,
  height int,
  legacy_asset_id text,                           -- asset id artifact (/_blob/<id>) saat migrasi
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index surveys_status_idx on public.surveys (status, created_at desc);
create index surveys_project_idx on public.surveys (project_id) where project_id is not null;
create index surveys_quo_idx on public.surveys (quo_no) where quo_no is not null;
create index survey_bidang_survey_idx on public.survey_bidang (survey_id, urut);
create index survey_photos_bidang_idx on public.survey_photos (bidang_id);

create trigger surveys_touch before update on public.surveys
  for each row execute function public.touch_updated_at();
create trigger survey_bidang_touch before update on public.survey_bidang
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------------

-- Hitung spare & m² dari ukuran (nilai kiriman diabaikan).
create or replace function public.survey_bidang_calc()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.survey_id is distinct from old.survey_id then
    raise exception 'bidang tidak boleh dipindah ke survey lain (hapus lalu buat baru)';
  end if;
  new.spare_lebar_cm := public.bidang_spare_cm(new.lebar_cm);
  new.spare_tinggi_cm := public.bidang_spare_cm(new.tinggi_cm);
  new.spare_kurang := public.bidang_spare_kurang(new.lebar_cm) or public.bidang_spare_kurang(new.tinggi_cm);
  new.m2_per_sisi := public.bidang_m2(new.spare_lebar_cm, new.spare_tinggi_cm);
  new.m2_total := new.m2_per_sisi * new.sisi;
  return new;
end;
$$;

create trigger survey_bidang_calc before insert or update on public.survey_bidang
  for each row execute function public.survey_bidang_calc();

-- Total per survey + aturan artifact: survey "dibaca" yang bidangnya diubah orang lapangan → balik "baru".
-- security definer: SPV boleh mengubah bidang, tapi kolom total/status di surveys hanya diubah di sini.
create or replace function public.survey_bidang_rollup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  sid uuid := coalesce(new.survey_id, old.survey_id);
begin
  update public.surveys s
     set jumlah_bidang = x.n,
         total_m2 = x.m2,
         status = case when x.reset then 'baru' else s.status end,
         read_at = case when x.reset then null else s.read_at end,
         read_by = case when x.reset then null else s.read_by end
    from (select count(*)::int as n, coalesce(sum(b.m2_total), 0) as m2,
                 (select s2.status = 'dibaca' and auth.uid() is not null and not public.sales_can_edit()
                    from public.surveys s2 where s2.id = sid) as reset
            from public.survey_bidang b where b.survey_id = sid) x
   where s.id = sid;
  return null;
end;
$$;

create trigger survey_bidang_rollup after insert or update or delete on public.survey_bidang
  for each row execute function public.survey_bidang_rollup();

-- Penjaga kolom surveys untuk pengguna biasa (auth.uid() terisi). Skrip impor/service role lewat.
--  - status dibaca/quo, quo_no, read_*: hanya admin/sales (Claude menandai lewat akun admin).
--  - SPV yang menyimpan ulang survey "dibaca" → status balik "baru" (sama dengan artifact).
--  - created_by/spv_id tidak bisa dipalsukan; total/jumlah hanya dari trigger rollup.
-- UPDATE bersarang dari trigger rollup (pg_trigger_depth() > 1) dilewatkan supaya total & status
-- hasil rollup tidak dikembalikan.
create or replace function public.surveys_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_staff boolean;
begin
  new.quo_no := nullif(upper(btrim(coalesce(new.quo_no, ''))), '');
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return new;                                   -- service role (impor/sync) atau dari rollup
  end if;
  is_staff := public.sales_can_edit();
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.jumlah_bidang := 0;
    new.total_m2 := 0;
    if not is_staff then
      new.spv_id := auth.uid();
      new.status := 'baru';
      new.quo_no := null;
    end if;
    -- Review Argon 18 Nov #4: kunci impor + penanda contoh hanya admin; read_* tidak bisa diketik saat INSERT.
    if not public.is_admin() then
      new.legacy_id := null;
      new.is_contoh := false;
    end if;
    if new.status = 'dibaca' then
      new.read_at := now();
      new.read_by := auth.uid();
    else
      new.read_at := null;
      new.read_by := null;
    end if;
    return new;
  end if;
  -- UPDATE
  new.created_by := old.created_by;
  new.total_m2 := old.total_m2;
  new.jumlah_bidang := old.jumlah_bidang;
  if not public.is_admin() then
    new.legacy_id := old.legacy_id;
    new.is_contoh := old.is_contoh;
  end if;
  if not is_staff then
    new.spv_id := old.spv_id;
    new.quo_no := old.quo_no;
    new.status := case when old.status = 'dibaca' then 'baru' else old.status end;
  end if;
  -- read_at/read_by tidak bisa diketik siapa pun: diisi saat masuk "dibaca", dikosongkan saat balik "baru".
  if new.status = 'dibaca' and old.status is distinct from 'dibaca' then
    new.read_at := now();
    new.read_by := auth.uid();
  elsif new.status = 'baru' then
    new.read_at := null;
    new.read_by := null;
  else
    new.read_at := old.read_at;
    new.read_by := old.read_by;
  end if;
  return new;
end;
$$;

create trigger surveys_guard before insert or update on public.surveys
  for each row execute function public.surveys_guard();

-- ---------------------------------------------------------------------------
-- RLS
-- Baca: semua user login (survey tidak memuat harga; Design butuh ukuran, boss baca semua).
-- Tulis: SPV/Sales/admin. SPV hanya survey miliknya (pembuat atau spv_id) yang belum "quo".
-- Hapus: admin/sales, atau SPV pemiliknya selama masih "baru". Penulisan utama lewat server action dengan client SESI USER
-- (bukan admin client) supaya trigger tahu siapa pelakunya.
-- ---------------------------------------------------------------------------
create or replace function public.survey_can_edit(sid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.sales_can_edit()
      or exists (select 1 from public.surveys s
                  where s.id = sid and (s.created_by = auth.uid() or s.spv_id = auth.uid())
                    and s.status <> 'quo'
                    and public.can_write_survey());
$$;
revoke execute on function public.survey_can_edit(uuid) from public, anon;
grant execute on function public.survey_can_edit(uuid) to authenticated, service_role;

alter table public.surveys enable row level security;
alter table public.survey_bidang enable row level security;
alter table public.survey_photos enable row level security;

create policy "surveys read" on public.surveys for select to authenticated using (true);
create policy "surveys insert" on public.surveys for insert to authenticated
  with check (public.can_write_survey() and created_by = auth.uid());
create policy "surveys update" on public.surveys for update to authenticated
  using (public.survey_can_edit(id)) with check (public.can_write_survey());
create policy "surveys delete" on public.surveys for delete to authenticated
  using (public.sales_can_edit()
         or (public.can_write_survey() and (created_by = auth.uid() or spv_id = auth.uid()) and status = 'baru'));

create policy "bidang read" on public.survey_bidang for select to authenticated using (true);
create policy "bidang write" on public.survey_bidang for all to authenticated
  using (public.survey_can_edit(survey_id)) with check (public.survey_can_edit(survey_id));

create policy "survey photos read" on public.survey_photos for select to authenticated using (true);
create policy "survey photos insert" on public.survey_photos for insert to authenticated
  with check (uploaded_by = auth.uid()
              and public.survey_can_edit((select b.survey_id from public.survey_bidang b where b.id = bidang_id)));
create policy "survey photos delete" on public.survey_photos for delete to authenticated
  using (public.sales_can_edit()
         or (uploaded_by = auth.uid()
             and public.survey_can_edit((select b.survey_id from public.survey_bidang b where b.id = bidang_id))));
-- File fisik di Storage dihapus server action (admin client) setelah baris ini terhapus; policy storage lama
-- hanya mengizinkan admin menghapus objek (lihat FASE0.md §11 R15).
