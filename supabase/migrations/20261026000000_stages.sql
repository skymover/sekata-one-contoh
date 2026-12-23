-- Tahapan project berbasis parameter: progress & status mengikuti tahap, bukan input manual.
-- Daftar tahap & bobot progress ada di src/lib/stages.ts.

alter table public.projects
  add column item_type text check (item_type in ('custom', 'general_ready', 'general_indent')),
  add column premium_material boolean not null default false,
  add column stage text,                    -- tahap terakhir (key di stages.ts)
  add column eta date;                      -- estimasi tiba di kantor (antrian cetak / indent)

alter table public.status_updates
  add column stage text,
  add column eta date;

-- Update status juga menggeser tahap & ETA project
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
         eta = case when new.stage is null then eta else new.eta end
   where id = new.project_id;
  return new;
end;
$$;
