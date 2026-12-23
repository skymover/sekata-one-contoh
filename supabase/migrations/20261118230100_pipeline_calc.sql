-- Fase 1 · M3 — diterapkan ke prod 18 Nov 2026 (precheck cocok, PGlite 180/0).
-- 04 · Nilai efektif pipeline (= tab _calc sheet v2) + fungsi rekonsiliasi sheet ↔ DB.
-- Semua fungsi SECURITY INVOKER: RLS sales_pipeline tetap berlaku (boss/sales baca semua baris, FAP cuma
-- baris Diproses, SPV/Design 0 baris). Karena boss sekarang boleh baca baris (jawaban user Q1), tidak perlu
-- fungsi definer untuk laporan.
-- FAP (18 Nov Q1): sales_pipeline_calc_at / view sales_pipeline_calc → hanya baris Diproses (RLS). Kolom
-- turunan yang melihat baris lain (direvisi, cek "dobel?", client_status_eff) dihitung dari baris yang
-- kelihatan saja, jadi tidak membocorkan baris non-Diproses. Laporan & rekon AGREGAT dibatasi ke
-- admin/sales/boss (+ service role): untuk FAP isinya pasti menyesatkan (mis. % berhasil 100%), jadi
-- rekon_agregat & laporan_1b mengembalikan 0 baris (sama seperti SPV/Design) dan rekon_vs_baseline
-- menolak (0 baris di fungsi itu berarti COCOK).
--
-- Rumus sheet yang di-port (reporting-analisa/v2/build.py):
--   Hari diam (build.py:229) = asof − max(Tgl, Last FU, Quo Date), hanya tahap Calon klien /
--     Penawaran terkirim dan kalau max > 0; selain itu kosong.
--   Tahap efektif (build.py:366-369) = 'direvisi' kalau Quo No dirujuk revisi_dari baris lain DAN
--     tahap ≠ Diproses; else 'batal_lost_auto' kalau Calon/Terkirim dan Hari diam > 45; else tahap.
--   Status (semua_defs.py) = Direvisi | Diproses | Batal/Lost (manual + auto) | Aktif.
--   Warna idle: > 15 kuning, > 30 merah, > 45 abu-abu (auto close). Perlu FU = 16–45 hari.
--   Sales (laporan) = sales_pic.bucket: RY → Raka, VAL → Dimas, RES + VLES → "Joint (ES)".
--     JANGAN pernah memetakan RES → Raka atau VLES → Dimas di angka per sales.
--   Diproses per bulan Tgl SO; kalau Tgl SO kosong pakai Quo Date (baris lama).

create or replace function public.jakarta_today()
returns date
language sql
stable
set search_path = public
as $$ select (now() at time zone 'Asia/Jakarta')::date $$;

create or replace function public.sales_pipeline_calc_at(p_asof date)
returns table (
  id uuid, tahap text, tgl date, pic text, sales text, klien text, client_id uuid, source text, interest text,
  project_name text, last_fu date, catatan text, quo_no text, quo_date date, quo_value numeric,
  company text, legacy_id text, revisi_dari text, so_date date, project_id uuid, owner_id uuid,
  import_batch_id uuid, sheet_row int, needs_review boolean,
  hari_diam int, direvisi boolean, tahap_efektif text, status text, idle text, perlu_fu boolean,
  client_status_eff text, client_type_eff text, consultant_eff text, project_type_eff text, termin_eff smallint,
  tgl_so_eff date, periode_tgl int, periode_quo int, periode_so int, cek text[]
)
language sql
stable
security invoker
set search_path = public
as $$
  with b as (
    select p.*, c.name as klien_name, sp.bucket, sp.series as pic_series,
           c.initial_status, c.default_client_type, c.default_project_type, c.default_termin,
           dc.name as default_consultant, oc.name as consultant_name,
           case when p.tahap in ('calon_klien', 'penawaran_terkirim')
                     and greatest(p.tgl, p.last_fu, p.quo_date) is not null
                then (p_asof - greatest(p.tgl, p.last_fu, p.quo_date))::int end as hari,
           (p.quo_no is not null and exists
              (select 1 from public.sales_pipeline r where r.revisi_dari = p.quo_no)) as dirujuk_revisi
      from public.sales_pipeline p
      join public.sales_clients c on c.id = p.client_id
      join public.sales_pic sp on sp.code = p.pic
      left join public.sales_consultants dc on dc.id = c.default_consultant_id
      left join public.sales_consultants oc on oc.id = p.consultant_id
  )
  select
    b.id, b.tahap, b.tgl, b.pic, b.bucket, b.klien_name, b.client_id, b.source, b.interest,
    b.project_name, b.last_fu, b.catatan, b.quo_no, b.quo_date, b.quo_value,
    b.company, b.legacy_id, b.revisi_dari, b.so_date, b.project_id, b.owner_id,
    b.import_batch_id, b.sheet_row, b.needs_review,
    b.hari,
    (b.dirujuk_revisi and b.tahap <> 'diproses'),
    case when b.dirujuk_revisi and b.tahap <> 'diproses' then 'direvisi'
         when b.hari > 45 then 'batal_lost_auto'
         else b.tahap end,
    case when b.dirujuk_revisi and b.tahap <> 'diproses' then 'Direvisi'
         when b.tahap = 'diproses' then 'Diproses'
         when b.tahap = 'batal_lost' or b.hari > 45 then 'Batal/Lost'
         else 'Aktif' end,
    -- baris Direvisi tidak diwarnai & tidak masuk Perlu FU (sama dengan filter view "Aktif" di sheet)
    case when not (b.dirujuk_revisi and b.tahap <> 'diproses') then
      case when b.hari > 45 then 'abu' when b.hari > 30 then 'merah' when b.hari > 15 then 'kuning' end
    end,
    coalesce(not (b.dirujuk_revisi and b.tahap <> 'diproses') and b.hari between 16 and 45, false),
    -- nilai efektif: override per baris → (baris legacy: tidak pakai default) → default klien
    case when b.client_status is not null then b.client_status
         when b.legacy_id is not null then null
         when exists (select 1 from public.sales_pipeline x
                       where x.client_id = b.client_id and x.tahap = 'diproses'
                         and x.id <> b.id and x.quo_date < b.tgl) then 'Existing'
         else b.initial_status end,
    coalesce(b.client_type, case when b.legacy_id is null then b.default_client_type end),
    coalesce(b.consultant_name, case when b.legacy_id is null then b.default_consultant end),
    coalesce(b.project_type, case when b.legacy_id is null then b.default_project_type end),
    coalesce(b.termin, case when b.legacy_id is null then b.default_termin end),
    coalesce(b.so_date, b.quo_date),
    to_char(b.tgl, 'YYYYMM')::int,
    to_char(b.quo_date, 'YYYYMM')::int,
    to_char(coalesce(b.so_date, b.quo_date), 'YYYYMM')::int,
    array_remove(array[
      case when b.quo_no is not null and b.quo_no !~ '^QUO/(KMP|SKT|MP)-(RY|ES|VL)/[0-9]{4}-[0-9]{3}$'
           then 'Format Quo No salah' end,
      case when b.quo_no is not null and substring(b.quo_no from '^QUO/[A-Z]+-([A-Z]+)/') <> b.pic_series
           then 'PIC tidak sesuai seri Quo No' end,
      case when b.quo_no is not null and b.quo_date is not null
                and substring(b.quo_no from '/([0-9]{4})-') <> to_char(b.quo_date, 'YYMM')
           then 'Bulan Quo No beda dengan Quo Date' end,
      case when b.quo_date < b.tgl then 'Quo Date lebih awal dari Tgl' end,
      case when b.last_fu < b.tgl then 'Last FU lebih awal dari Tgl' end,
      case when b.source is null then 'Source kosong' end,
      case when b.interest is null then 'Interest kosong' end,
      case when b.tahap in ('penawaran_terkirim', 'diproses')
                and (b.quo_no is null or b.quo_date is null or coalesce(b.quo_value, 0) <= 0
                     or btrim(coalesce(b.project_name, '')) = '')
           then 'Data penawaran belum lengkap' end,
      case when b.tahap = 'calon_klien' and b.quo_no is not null then 'Ada Quo No tapi tahap Calon klien' end,
      case when b.tahap = 'batal_lost' and btrim(coalesce(b.catatan, '')) = '' then 'Batal/Lost tanpa alasan' end,
      case when b.tahap = 'diproses' and b.so_date is null and b.legacy_id is null then 'Diproses tanpa Tgl SO' end,
      case when b.so_date is not null and b.tahap <> 'diproses' then 'Tgl SO terisi tapi belum Diproses' end,
      case when b.so_date < b.quo_date then 'Tgl SO lebih awal dari Quo Date' end,
      case when b.tahap = 'diproses' and b.dirujuk_revisi then 'Quo ini udah direvisi tapi masih Diproses (dobel?)' end,
      case when b.tahap = 'diproses' and b.legacy_id is null
                and (b.termin is null and b.default_termin is null) then 'Termin kosong' end,
      case when b.tahap = 'diproses' and b.legacy_id is null
                and (b.project_type is null and b.default_project_type is null) then 'Project Type kosong' end,
      case when b.needs_review then 'Perlu dilengkapi (dari Accurate)' end
    ], null)
  from b;
$$;

create view public.sales_pipeline_calc with (security_invoker = true) as
  select * from public.sales_pipeline_calc_at(public.jakarta_today());

-- ---------------------------------------------------------------------------
-- Rekonsiliasi
-- ---------------------------------------------------------------------------

-- Agregat per bulan Quo Date × PT × PIC (format sama dengan tab Rekonsiliasi kolom F/G/K).
-- Diproses dihitung walau Quo No kosong (asal ada Quo Date; PT jatuh ke prefix legacy_id), penawaran
-- = jumlah Quo No. Baris tanpa Quo Date tidak punya periode → dilaporkan terpisah oleh skrip rekon.
-- p_batch: batasi ke satu batch impor (null = semua baris); p_legacy_only: cuma baris legacy_id
-- (= definisi kolom "v2" di sheet, untuk dibandingkan dengan sales_legacy_baseline).
create or replace function public.sales_rekon_agregat(p_batch uuid default null, p_legacy_only boolean default false)
returns table (periode int, company text, pic text, diproses_jml int, diproses_nilai numeric, penawaran_jml int)
language sql
stable
security invoker
set search_path = public
as $$
  select to_char(p.quo_date, 'YYYYMM')::int, p.company, p.pic,
         (count(*) filter (where p.tahap = 'diproses'))::int,
         coalesce(sum(p.quo_value) filter (where p.tahap = 'diproses'), 0),
         count(p.quo_no)::int
    from public.sales_pipeline p
   where p.quo_date is not null
     and (p_batch is null or p.import_batch_id = p_batch)
     and (not p_legacy_only or p.legacy_id is not null)
     and (auth.uid() is null or public.can_read_pipeline_all())   -- FAP: 0 baris (lihat header)
   group by 1, 2, 3;
$$;

-- Selisih DB (baris legacy) vs angka asli CRM v1. Hasil kosong = COCOK SEMUA.
-- Karena hasil kosong berarti COCOK, pemanggil selain admin/service role DITOLAK (baseline admin-only)
-- (bukan diberi 0 baris yang terbaca seperti COCOK). Baseline sendiri admin-only (RLS).
create or replace function public.sales_rekon_vs_baseline()
returns table (periode int, company text, pic text,
               asli_jml int, db_jml int, asli_nilai numeric, db_nilai numeric, asli_penawaran int, db_penawaran int)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
begin
  -- Review Argon 18 Nov #1: baseline admin-only (RLS), jadi non-admin akan membaca baseline kosong → selisih
  -- palsu / "COCOK" palsu. Fungsi ini alat rekon admin: selain admin + service role DITOLAK.
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select coalesce(b.periode, v.periode), coalesce(b.company, v.company), coalesce(b.pic, v.pic),
         b.diproses_jml, v.diproses_jml, b.diproses_nilai, v.diproses_nilai, b.penawaran_jml, v.penawaran_jml
    from public.sales_legacy_baseline b
    full join public.sales_rekon_agregat(null, true) v
      on v.periode = b.periode and v.company = b.company and v.pic = b.pic
   where coalesce(b.diproses_jml, 0) <> coalesce(v.diproses_jml, 0)
      or coalesce(b.diproses_nilai, 0) <> coalesce(v.diproses_nilai, 0)
      or coalesce(b.penawaran_jml, 0) <> coalesce(v.penawaran_jml, 0);
end;
$$;

-- Laporan 1b "Hasil penawaran per bulan" (per bulan Quo Date, revisi tidak dihitung dobel).
-- Dipakai sebagai cek kedua: harus sama dengan Laporan 1b sheet pada tanggal snapshot (p_asof).
create or replace function public.sales_laporan_1b(p_year int, p_asof date default null)
returns table (periode int, penawaran int, diproses int, batal_lost int, terbuka int,
               pct_berhasil numeric, nilai_batal_lost numeric, nilai_terbuka numeric)
language sql
stable
security invoker
set search_path = public
as $$
  select c.periode_quo,
         count(*)::int,
         (count(*) filter (where c.status = 'Diproses'))::int,
         (count(*) filter (where c.status = 'Batal/Lost'))::int,
         (count(*) filter (where c.status = 'Aktif'))::int,
         round(100.0 * count(*) filter (where c.status = 'Diproses')
               / nullif(count(*) filter (where c.status in ('Diproses', 'Batal/Lost')), 0), 0),
         coalesce(sum(c.quo_value) filter (where c.status = 'Batal/Lost'), 0),
         coalesce(sum(c.quo_value) filter (where c.status = 'Aktif'), 0)
    from public.sales_pipeline_calc_at(coalesce(p_asof, public.jakarta_today())) c
   where c.quo_no is not null and c.status <> 'Direvisi'
     and c.quo_date >= make_date(p_year, 1, 1) and c.quo_date < make_date(p_year + 1, 1, 1)
     and (auth.uid() is null or public.can_read_pipeline_all())   -- FAP: 0 baris (lihat header)
   group by 1
   order by 1;
$$;

revoke execute on function public.sales_pipeline_calc_at(date) from public, anon;
revoke execute on function public.sales_rekon_agregat(uuid, boolean) from public, anon;
revoke execute on function public.sales_rekon_vs_baseline() from public, anon;
revoke execute on function public.sales_laporan_1b(int, date) from public, anon;
grant execute on function public.sales_pipeline_calc_at(date) to authenticated, service_role;
grant execute on function public.sales_rekon_agregat(uuid, boolean) to authenticated, service_role;
grant execute on function public.sales_rekon_vs_baseline() to authenticated, service_role;
grant execute on function public.sales_laporan_1b(int, date) to authenticated, service_role;
