-- Fase 1 · M2 — diterapkan ke prod 18 Nov 2026 (precheck cocok, PGlite 180/0).
-- 02 · Modul Katalog material & test print (pengganti artifact "Katalog Material & Test Print",
-- collections materials / riwayat / harga).
--   materials        ← materials/<slug>
--   material_history ← riwayat/<id>   (1 baris = 1 RO × material)
--   material_prices  ← harga/<slug>.baris[]   HARGA MODAL/SUPPLIER: baca admin + boss, tulis admin
--   sell_prices      ← preset artifact Kalkulator Bidang   HARGA JUAL: baca admin + sales + boss, tulis admin
--   katalog_links    → link mode klien tanpa login (token), dibaca lewat RPC katalog_publik()
-- Harga jual dan modal sengaja DUA TABEL (jawaban user 18 Nov Q3): RLS Postgres per baris, bukan per
-- kolom, jadi kolom modal di tabel yang bisa dibaca sales pasti ikut terbaca lewat select("*").

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),   -- doc id artifact (m03, xq4097, vinyl-fabricbacked)
  kode text not null check (btrim(kode) <> ''),
  nama text not null default '',                  -- artifact cuma mewajibkan kode
  jenis text check (jenis in ('Vinyl print', 'Spun Pearl', 'Tekstil', 'Ningrat', 'Kain', 'Sincol', 'Sticker')),
  finish text,
  lebar text,                                      -- teks bebas seperti di artifact
  cocok text,
  catatan text,                                    -- TAMPIL KE KLIEN
  catatan_internal text,
  item_accurate text,                              -- nama/kode item di Accurate
  cek text[] not null default '{}' check (cek <@ array['jenis', 'finish', 'lebar', 'cocok']),  -- "perlu dicek"
  urut int not null default 0,
  foto_path text,                                  -- storage bucket photos: katalog/<slug>/<file>.jpg
  legacy_foto_id text,                             -- artifact fotoId saat migrasi
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.material_history (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                           -- r001…r067 / id otomatis artifact
  material_id uuid not null references public.materials (id) on delete cascade,
  tipe text not null default 'Test print' check (tipe in ('Test print', 'Mock up', 'Cetak besar', 'Indent')),
  tanggal date,                                    -- "2026-07" → 2026-07-01 + presisi 'bulan'
  tanggal_presisi text not null default 'hari' check (tanggal_presisi in ('hari', 'bulan')),
  ro_no text,                                      -- RO/KMP-ES/2607-001 (internal)
  project_id uuid references public.projects (id) on delete set null,   -- ditautkan lewat ro_no
  proyek text,                                     -- nama proyek seperti di artifact (internal)
  varian text,                                     -- "M70 + Emboss"
  ukuran text,
  hasil text not null default 'menunggu'
    check (hasil in ('disetujui', 'dipakai', 'menunggu', 'tidak_dipilih', 'info')),
  catatan text,                                    -- internal
  perlu_cek boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (tanggal_presisi = 'hari' or tanggal is null or extract(day from tanggal) = 1)
);

-- Harga MODAL / supplier per material (artifact Katalog koleksi `harga`, sumber mis. "Supplier Contoh SQ.2026.01.00001").
-- Baca: admin + boss (jawaban user 18 Nov Q2). Tulis: admin. Harga jual TIDAK di sini (lihat sell_prices).
create table public.material_prices (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id) on delete cascade,
  urut smallint not null default 0,
  label text not null check (btrim(label) <> ''),
  nilai_teks text not null,                        -- persis artifact: "Rp 2.300.000/m²"
  nilai numeric(16, 2),                            -- hasil parse (null kalau tidak bisa dibaca)
  satuan text,                                     -- 'm2' | 'panel' | 'roll' | … hasil parse, teks bebas
  sumber text,                                     -- "draft supplier", "Supplier Contoh SQ.2026.01.00001"
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Harga JUAL / preset Kalkulator Bidang (jawaban user 18 Nov Q3: boleh dibaca sales untuk menghitung
-- penawaran). Kolom = input hitungQuote() di src/lib/bidang.ts: hargaPerM2 + diskonPersen (material),
-- instalasiPerM2 + minCharge (instalasi). Contoh preset artifact: Vinyl 895.000 disc 10%, instalasi luar
-- kota 135.000, min charge 850.000. Baca: admin + sales + boss. Tulis: ADMIN saja.
-- Jangan pernah menaruh harga modal/supplier di sini.
create table public.sell_prices (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('material', 'instalasi')),
  material_id uuid references public.materials (id) on delete set null,   -- opsional: preset bisa umum ("Vinyl")
  label text not null check (btrim(label) <> ''),
  harga numeric(16, 2) not null check (harga >= 0),                       -- per satuan (Rp/m² untuk m2)
  satuan text not null default 'm2',
  diskon_persen numeric(5, 2) not null default 0 check (diskon_persen between 0 and 100),
  min_charge numeric(16, 2) check (min_charge is null or min_charge >= 0), -- minimum charge instalasi
  catatan text,
  aktif boolean not null default true,
  urut smallint not null default 0,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (kind, label)                                                     -- kunci impor ulang preset
);

-- Link mode klien (pengganti toggle "Klien" artifact yang cuma tampilan). Token acak 32 byte dikirim
-- sekali ke admin; yang disimpan hanya sha256-nya.
create table public.katalog_links (
  id uuid primary key default gen_random_uuid(),
  token_sha256 text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  label text not null,                             -- "Showroom tablet", "Klien Bpk X"
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index materials_urut_idx on public.materials (urut, kode);
create index material_history_material_idx on public.material_history (material_id, tanggal desc);
create index material_history_ro_idx on public.material_history (ro_no) where ro_no is not null;
create index material_history_project_idx on public.material_history (project_id) where project_id is not null;
create index material_prices_material_idx on public.material_prices (material_id, urut);
create index sell_prices_kind_idx on public.sell_prices (kind, urut);

create trigger materials_touch before update on public.materials
  for each row execute function public.touch_updated_at();
create trigger material_history_touch before update on public.material_history
  for each row execute function public.touch_updated_at();
create trigger material_prices_touch before update on public.material_prices
  for each row execute function public.touch_updated_at();
create trigger sell_prices_touch before update on public.sell_prices
  for each row execute function public.touch_updated_at();

-- Riwayat ditulis juga oleh design/sales (jawaban user 18 Nov Q5). Untuk non-admin: created_by = pelaku
-- (tidak bisa dipalsukan, tidak bisa dipindah ke orang lain) dan legacy_id (kunci impor/rekon) terkunci.
-- Service role (impor) dan admin dilewatkan.
create or replace function public.material_history_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if public.is_admin() then
      new.created_by := coalesce(new.created_by, auth.uid());
    else
      new.created_by := auth.uid();
      new.legacy_id := null;
      -- Review Argon 18 Nov #2: tautan project hanya dari kecocokan tunggal ro_no (trigger link), bukan ketikan.
      -- Update bersarang dari projects_link_material_history (depth > 1) tetap boleh mengisi project_id.
      if pg_trigger_depth() = 1 then
        new.project_id := null;
      end if;
    end if;
  elsif not public.is_admin() then
    new.created_by := old.created_by;
    new.legacy_id := old.legacy_id;
    if pg_trigger_depth() = 1 then
      new.project_id := old.project_id;          -- ro_no berubah → trigger link melepas + mencari ulang
    end if;
  end if;
  return new;
end;
$$;

create trigger material_history_guard before insert or update on public.material_history
  for each row execute function public.material_history_guard();

-- Tautkan riwayat ke project lewat nomor RO (projects.ro_no bisa berisi beberapa RO dipisah koma).
-- Hanya mengisi kalau project_id masih kosong dan tepat SATU project cocok.
create or replace function public.material_history_link_project()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hit uuid[];
begin
  new.ro_no := nullif(upper(btrim(coalesce(new.ro_no, ''))), '');
  -- RO dikoreksi tanpa memilih project manual → tautan lama dilepas lalu dicari ulang
  if tg_op = 'UPDATE' and new.ro_no is distinct from old.ro_no
     and new.project_id is not distinct from old.project_id then
    new.project_id := null;
  end if;
  if new.project_id is null and new.ro_no is not null then
    select array_agg(p.id) into hit
      from public.projects p
     where new.ro_no = any (select upper(btrim(x)) from unnest(string_to_array(coalesce(p.ro_no, ''), ',')) x);
    if cardinality(hit) = 1 then
      new.project_id := hit[1];
    end if;
  end if;
  return new;
end;
$$;

create trigger material_history_link before insert or update of ro_no, project_id on public.material_history
  for each row execute function public.material_history_link_project();

-- Arah sebaliknya: project baru / ro_no project diisi belakangan → riwayat yang belum tertaut ikut tertaut,
-- hanya untuk RO yang dimiliki tepat satu project.
create or replace function public.projects_link_material_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.ro_no is not null then
    update public.material_history h
       set project_id = new.id
     where h.project_id is null
       and h.ro_no = any (select upper(btrim(x)) from unnest(string_to_array(new.ro_no, ',')) x)
       and (select count(*) from public.projects p
             where h.ro_no = any (select upper(btrim(y)) from unnest(string_to_array(coalesce(p.ro_no, ''), ',')) y)) = 1;
  end if;
  return null;
end;
$$;

create trigger projects_link_material_history after insert or update of ro_no on public.projects
  for each row execute function public.projects_link_material_history();

-- ---------------------------------------------------------------------------
-- RLS (disesuaikan dengan jawaban user 18 Nov Q2, Q3, Q5)
--  materials: baca semua user login, tulis admin.
--  material_history: baca semua user login (termasuk catatan internal & RO; SPV/Design perlu tahu material
--    yang pernah dipakai). Tambah: admin, design, sales. Ubah/hapus: admin semua baris; design/sales hanya
--    baris yang MEREKA buat (created_by) dan selama masih di tim itu. Baris hasil impor (created_by null) →
--    admin saja. SPV/FAP/boss: baca saja.
--  material_prices (modal/supplier): baca admin + boss, tulis admin. Sales/FAP/SPV/Design: tidak sama sekali.
--  sell_prices (harga jual/preset kalkulator): baca admin + sales + boss, tulis admin.
--  katalog_links: admin saja.
--  Pengunjung tanpa login: tidak ada akses tabel maupun RPC; halaman /k/[token] dirender server.
-- ---------------------------------------------------------------------------
alter table public.materials enable row level security;
alter table public.material_history enable row level security;
alter table public.material_prices enable row level security;
alter table public.sell_prices enable row level security;
alter table public.katalog_links enable row level security;

create policy "materials read" on public.materials for select to authenticated using (true);
create policy "materials admin" on public.materials for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "material history read" on public.material_history for select to authenticated using (true);
create policy "material history admin" on public.material_history for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "material history insert" on public.material_history for insert to authenticated
  with check ((public.has_team('design') or public.has_team('sales')) and created_by = auth.uid());
create policy "material history update own" on public.material_history for update to authenticated
  using ((public.has_team('design') or public.has_team('sales')) and created_by = auth.uid())
  with check ((public.has_team('design') or public.has_team('sales')) and created_by = auth.uid());
create policy "material history delete own" on public.material_history for delete to authenticated
  using ((public.has_team('design') or public.has_team('sales')) and created_by = auth.uid());

create policy "material prices read" on public.material_prices for select to authenticated
  using (public.is_admin() or public.has_team('boss'));
create policy "material prices admin" on public.material_prices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "sell prices read" on public.sell_prices for select to authenticated
  using (public.is_admin() or public.has_team('sales') or public.has_team('boss'));
create policy "sell prices admin" on public.sell_prices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "katalog links admin" on public.katalog_links for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Mode klien: kolom aman saja (tanpa RO, proyek, catatan internal, harga). TIDAK membaca material_prices
-- maupun sell_prices sama sekali. TIDAK di-grant ke anon:
-- hanya route handler /k/[token] (server, service role) yang memanggilnya, jadi rate limit di route
-- handler tidak bisa dilewati lewat /rest/v1/rpc. Foto dikembalikan sebagai path; route handler membuat
-- signed URL (bucket photos privat).
create or replace function public.katalog_publik(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  link_id uuid;
begin
  if p_token is null or length(p_token) < 32 then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select l.id into link_id
    from public.katalog_links l
   where l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     and l.revoked_at is null
     and (l.expires_at is null or l.expires_at > now());
  if link_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.katalog_links set last_used_at = now() where id = link_id;
  return jsonb_build_object(
    'materials', coalesce((
      select jsonb_agg(jsonb_build_object(
               'slug', m.slug, 'kode', m.kode, 'nama', m.nama, 'jenis', m.jenis, 'finish', m.finish,
               'lebar', m.lebar, 'cocok', m.cocok, 'catatan', m.catatan, 'foto_path', m.foto_path)
             order by m.urut, m.kode)
        from public.materials m where m.aktif), '[]'::jsonb),
    'riwayat', coalesce((
      select jsonb_agg(jsonb_build_object(
               'material', m.slug, 'tipe', h.tipe,
               'bulan', to_char(h.tanggal, 'YYYY-MM'),          -- klien cukup bulan
               'varian', h.varian, 'ukuran', h.ukuran, 'hasil', h.hasil)
             order by h.tanggal desc nulls last)
        from public.material_history h join public.materials m on m.id = h.material_id
       where m.aktif), '[]'::jsonb));
end;
$$;

revoke execute on function public.katalog_publik(text) from public, anon, authenticated;
grant execute on function public.katalog_publik(text) to service_role;
