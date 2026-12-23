-- Update (catatan) bisa diedit pengirimnya / superuser; tandai kapan terakhir diedit.
alter table public.status_updates add column if not exists edited_at timestamptz;

notify pgrst, 'reload schema';
