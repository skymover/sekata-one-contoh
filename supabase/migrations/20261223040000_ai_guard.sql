-- Pertanyaan ke AI yang ditolak penjaga: 'luar' = di luar urusan kantor, 'serangan' = mencoba mengubah aturan AI. Kosong = dijawab.
alter table public.ai_log add column if not exists blokir text check (blokir in ('luar', 'serangan'));
