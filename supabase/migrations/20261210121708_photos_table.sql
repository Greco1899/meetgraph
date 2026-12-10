-- One row per photo in the event-photos bucket, so the pool lives in the database and arrives live over Realtime.
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  path text not null unique check (path ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'),
  participant_id uuid references public.participants(id) on delete set null,
  caption text check (char_length(caption) <= 140),
  width int check (width > 0),
  height int check (height > 0),
  created_at timestamptz not null default now()
);

create index photos_created_at on public.photos (created_at desc);

alter table public.photos enable row level security;

create policy "anyone can browse photos" on public.photos for select using (true);
-- A row can only point at a file that was really uploaded to the bucket.
create policy "anyone can add an uploaded photo" on public.photos for insert with check (
  exists (select 1 from storage.objects o where o.bucket_id = 'event-photos' and o.name = path)
);

alter publication supabase_realtime add table public.photos;
