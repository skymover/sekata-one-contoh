-- Tag desain di level project (foto ikut, kecuali dikoreksi per foto) dan rencana pasang tentatif/pasti.

alter table public.projects
  add column design_tags text[] not null default '{}',
  add column install_confirmed boolean not null default false;

-- true = tag foto sudah dikoreksi manual, tidak ikut berubah saat tag project diubah.
alter table public.photos
  add column tags_custom boolean not null default false;

-- Rencana pasang di update koordinasi: pasti atau masih tentatif.
alter table public.status_updates
  add column confirmed boolean;

-- Foto yang tag-nya sudah direview manual dianggap koreksi per foto.
update public.photos set tags_custom = true where tags_reviewed and cardinality(tags) > 0;
