-- Tabel Hub lama boleh dibaca semua user yang login. Akun yang cuma Operational dan akun demo (dipakai bersama) tidak perlu,
-- jadi ditutup untuk keduanya, baca maupun tulis. Peran lain tidak berubah.
create or replace function public.boleh_data_hub() returns boolean
  language sql stable security definer set search_path to 'public' as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'demo')::boolean, false) = false
     and exists (select 1 from public.profiles where id = auth.uid() and not must_set_password and (role = 'admin' or not teams <@ array['operational']));
$$;
revoke execute on function public.boleh_data_hub() from public, anon;
grant execute on function public.boleh_data_hub() to authenticated, service_role;

do $$
declare t text;
begin
  foreach t in array array['projects', 'photos', 'materials', 'material_history', 'material_prices', 'sell_prices', 'status_updates', 'surveys', 'survey_bidang', 'survey_photos', 'design_tags', 'flags',
                           'sales_pipeline', 'sales_clients', 'sales_followups', 'sales_consultants', 'sales_targets', 'sales_pic'] loop
    execute format('drop policy if exists "akun aktif" on public.%I', t);
    execute format('drop policy if exists "data hub" on public.%I', t);
    execute format('create policy "data hub" on public.%I as restrictive for all to authenticated using (public.boleh_data_hub()) with check (public.boleh_data_hub())', t);
  end loop;
end $$;
alter policy "photos bucket read" on storage.objects using (bucket_id = 'photos' and public.boleh_data_hub());
alter policy "photos bucket upload" on storage.objects with check (bucket_id = 'photos' and not public.is_read_only() and public.boleh_data_hub());
