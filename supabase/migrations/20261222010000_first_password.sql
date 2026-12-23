-- Login pertama wajib membuat password sendiri (22 Des 2026). Akun baru otomatis true; akun lama tidak berubah.
alter table public.profiles add column if not exists must_set_password boolean not null default false;
alter table public.profiles alter column must_set_password set default true;

-- Penanda ini hanya boleh diubah server (service role) sesudah password benar-benar tersimpan.
create or replace function public.guard_must_set_password()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.must_set_password is distinct from old.must_set_password and auth.uid() is not null then
    raise exception 'must_set_password hanya diubah server' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_must_set_password on public.profiles;
create trigger guard_must_set_password
  before update on public.profiles
  for each row execute function public.guard_must_set_password();
