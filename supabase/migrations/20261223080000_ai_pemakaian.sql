-- Pemakaian token Ask AI per bulan, untuk memperkirakan biaya kalau pindah dari Aria ke API resmi atau OpenRouter.
alter table public.ai_log add column if not exists token_cache int; -- bagian dari token_masuk yang dibaca dari cache (harganya jauh lebih murah)

-- `sibuk` = jam tarif penuh DeepSeek: Senin-Jumat 01-04 dan 06-10 UTC (08-11 dan 13-17 WIB); di luar itu separuh harga.
create or replace view public.ai_pemakaian with (security_invoker = true) as
select to_char(dibuat at time zone 'Asia/Jakarta', 'YYYY-MM') as bulan, user_id,
       extract(isodow from dibuat at time zone 'UTC') < 6 and extract(hour from dibuat at time zone 'UTC') in (1, 2, 3, 6, 7, 8, 9) as sibuk,
       count(*)::int as tanya, count(*) filter (where blokir is not null)::int as ditolak,
       coalesce(sum(token_masuk), 0)::bigint as masuk, coalesce(sum(token_cache), 0)::bigint as cache, coalesce(sum(token_keluar), 0)::bigint as keluar,
       min(dibuat) as awal, max(dibuat) as akhir
from public.ai_log group by 1, 2, 3;
revoke all on public.ai_pemakaian from anon, public;
grant select on public.ai_pemakaian to authenticated, service_role;
