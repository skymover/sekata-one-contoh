-- Kunci AI + token Accurate disimpan di Supabase Vault (terenkripsi, tidak ikut backup tabel). Hanya server (service role) yang bisa membaca.
-- Isi / ganti: node scripts/analisis/pasang-rahasia.mjs
create extension if not exists supabase_vault with schema vault;
create or replace function public.rahasia_ai() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb) from vault.decrypted_secrets
  where name in ('AI_API_KEY', 'ACCURATE_API_TOKEN', 'ACCURATE_SIGNATURE_SECRET');
$$;
revoke all on function public.rahasia_ai() from public, anon, authenticated;
grant execute on function public.rahasia_ai() to service_role;
