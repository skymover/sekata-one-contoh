-- Tahap bisa baru "sebagian" (bidang siap sebagian, barang datang sebagian, pasang bertahap).
-- Update terakhir per tahap yang menentukan: Sebagian = setengah bobot, Beres = penuh.
alter table public.status_updates add column if not exists partial boolean not null default false;
alter table public.projects add column if not exists stage_partial boolean not null default false;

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
         stage_partial = case when new.stage is null then stage_partial else new.partial end,
         eta = case when new.stage is null then eta else new.eta end,
         billing = coalesce(new.billing, billing)
   where id = new.project_id;
  return new;
end;
$$;

notify pgrst, 'reload schema';
