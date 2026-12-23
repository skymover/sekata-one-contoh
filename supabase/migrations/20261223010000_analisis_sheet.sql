-- Sheet yang dipakai halaman Analisis, disimpan di database dengan struktur yang sama: satu baris sheet = satu baris di sini,
-- sel[1] = kolom A, sel[2] = kolom B, dst. Web hanya membaca/menulis tabel ini. Laptop menyalin tulisan web ke Google Sheets
-- (tabel analisis_tulis = antrean) dan menyalin perubahan orang lain di sheet kembali ke sini (cermin_web.py).
create table if not exists public.analisis_sheet (
  tab text not null check (tab in ('CRM', 'MasterData', 'Lists', 'Data', 'Jawaban', 'TagUnusual', 'Target', 'Kontrol')),
  baris int not null check (baris between 1 and 20000),
  sel text[] not null default '{}',
  primary key (tab, baris)
);
create table if not exists public.analisis_tulis (
  id bigint generated always as identity primary key,
  tab text not null,
  baris int not null,
  kolom int not null,            -- kolom pertama (1 = A)
  nilai jsonb not null,          -- baris x kolom, nilai asli untuk Google Sheets
  tampil jsonb not null,         -- bentuk yang sama, teks seperti tampil di sheet
  ref text not null default '',  -- No. QUO untuk tab CRM
  oleh uuid references public.profiles (id) on delete set null,
  dibuat timestamptz not null default now(),
  status text not null default 'antre' check (status in ('antre', 'selesai', 'gagal')),
  pesan text,
  disalin timestamptz
);
create index if not exists analisis_tulis_antre on public.analisis_tulis (id) where status = 'antre';

alter table public.analisis_sheet enable row level security;
alter table public.analisis_tulis enable row level security;
drop policy if exists "sheet developer read" on public.analisis_sheet;
create policy "sheet developer read" on public.analisis_sheet for select to authenticated using (public.has_team('developer'));
drop policy if exists "tulis developer read" on public.analisis_tulis;
create policy "tulis developer read" on public.analisis_tulis for select to authenticated using (public.has_team('developer'));

-- Baca satu range seperti Google Sheets: baris kosong di ujung dibuang, baris kosong di tengah tetap ada.
create or replace function public.analisis_baca(p_tab text, r1 int, k1 int, r2 int, k2 int) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with isi as (
    select s.baris, (select jsonb_agg(coalesce(s.sel[k], '') order by k) from generate_series(k1, k2) k) as v,
           exists (select 1 from generate_series(k1, k2) k where coalesce(s.sel[k], '') <> '') as ada
    from public.analisis_sheet s where s.tab = p_tab and s.baris between r1 and r2
  ), ujung as (select max(baris) as n from isi where ada)
  select coalesce(jsonb_agg(coalesce(isi.v, '[]'::jsonb) order by g.b), '[]'::jsonb)
  from ujung, generate_series(r1, ujung.n) as g(b) left join isi on isi.baris = g.b;
$$;

-- Tempel nilai ke salinan sheet. Baris CRM dicari lewat No. QUO (kolom S); tab daftar selalu ditambah di baris kosong berikutnya.
create or replace function public.analisis_tempel(p_tab text, p_baris int, p_kolom int, p_tampil jsonb, p_ref text) returns int
language plpgsql security invoker set search_path = '' as $$
declare b int := p_baris; i int; j int; s text[]; kunci int;
begin
  if p_tab = 'CRM' then
    select baris into b from public.analisis_sheet where tab = 'CRM' and sel[19] = p_ref and p_ref <> '' order by (baris = p_baris) desc, baris limit 1;
    if b is null then return null; end if;
  elsif p_tab in ('Jawaban', 'TagUnusual', 'Lists') then
    kunci := case when p_tab = 'Lists' then 11 else 2 end;
    select coalesce(max(baris), 1) + 1 into b from public.analisis_sheet where tab = p_tab and coalesce(sel[kunci], '') <> '';
  end if;
  for i in 0 .. jsonb_array_length(p_tampil) - 1 loop
    select sel into s from public.analisis_sheet where tab = p_tab and baris = b + i;
    s := coalesce(s, '{}');
    for j in 0 .. jsonb_array_length(p_tampil -> i) - 1 loop
      while coalesce(array_length(s, 1), 0) < p_kolom + j loop s := s || ''::text; end loop;
      s[p_kolom + j] := p_tampil -> i ->> j;
    end loop;
    insert into public.analisis_sheet (tab, baris, sel) values (p_tab, b + i, s) on conflict (tab, baris) do update set sel = excluded.sel;
  end loop;
  return b;
end $$;

-- Tulisan dari web: langsung masuk database + antre untuk disalin ke Google Sheets. null = baris CRM tidak lagi berisi QUO itu.
create or replace function public.analisis_simpan(p_tab text, p_baris int, p_kolom int, p_nilai jsonb, p_tampil jsonb, p_ref text, p_oleh uuid) returns int
language plpgsql security invoker set search_path = '' as $$
declare b int;
begin
  perform pg_advisory_xact_lock(hashtext('analisis_sheet'));
  b := public.analisis_tempel(p_tab, p_baris, p_kolom, p_tampil, p_ref);
  if b is null then return null; end if;
  insert into public.analisis_tulis (tab, baris, kolom, nilai, tampil, ref, oleh) values (p_tab, b, p_kolom, p_nilai, p_tampil, p_ref, p_oleh);
  return b;
end $$;

-- Isi satu tab dari Google Sheets, lalu tempel lagi tulisan web yang belum sempat disalin supaya tidak hilang.
create or replace function public.analisis_cermin(p_tab text, p_isi jsonb) returns int
language plpgsql security invoker set search_path = '' as $$
declare t record; n int;
begin
  perform pg_advisory_xact_lock(hashtext('analisis_sheet'));
  delete from public.analisis_sheet where tab = p_tab;
  insert into public.analisis_sheet (tab, baris, sel)
    select p_tab, o::int, array(select x from jsonb_array_elements_text(r) with ordinality as e(x, k) order by k)
    from jsonb_array_elements(p_isi) with ordinality as a(r, o) where jsonb_array_length(r) > 0;
  get diagnostics n = row_count;
  for t in select * from public.analisis_tulis where status = 'antre' and tab = p_tab order by id loop
    perform public.analisis_tempel(t.tab, t.baris, t.kolom, t.tampil, t.ref);
  end loop;
  return n;
end $$;

revoke all on function public.analisis_tempel(text, int, int, jsonb, text), public.analisis_simpan(text, int, int, jsonb, jsonb, text, uuid), public.analisis_cermin(text, jsonb) from public, anon, authenticated;
revoke all on function public.analisis_baca(text, int, int, int, int) from public, anon;
grant execute on function public.analisis_tempel(text, int, int, jsonb, text), public.analisis_simpan(text, int, int, jsonb, jsonb, text, uuid), public.analisis_cermin(text, jsonb) to service_role;
grant execute on function public.analisis_baca(text, int, int, int, int) to authenticated, service_role;

-- CRM dengan nama kolom, untuk laporan dan AI agent nanti.
create or replace view public.analisis_crm with (security_invoker = true) as
  select baris, sel[1] as id, sel[2] as company, sel[3] = 'TRUE' as closed, sel[4] as pic, sel[5] as tgl, sel[6] as nama_client, sel[7] as kontak,
         sel[8] as nama_project, sel[9] as client_status, sel[10] as client_type, sel[11] as consultant, sel[12] as interest_detail, sel[13] as source,
         sel[14] as campaign, sel[15] as project_type, sel[16] as leads_status, sel[18] as quo_date, sel[19] as quo_no, sel[20] as quo_value,
         sel[21] as quo_status, sel[22] as termin, sel[23] as usia_leads, sel[24] as last_follow_up, sel[25] as days_since_last_fu, sel[26] as bulan_quo
  from public.analisis_sheet where tab = 'CRM' and baris > 2 and coalesce(sel[19], '') <> '';
revoke all on public.analisis_crm from anon;
