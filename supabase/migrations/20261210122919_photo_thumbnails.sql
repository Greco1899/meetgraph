-- A small copy of each photo for the grid, so browsing on venue Wi-Fi doesn't pull every full-size image.
-- Nullable: older rows have no thumbnail and fall back to the full image.
alter table public.photos
  add column thumb_path text unique check (thumb_path ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$');

-- Like path, a thumbnail may only point at a file that was really uploaded to the bucket.
drop policy "anyone can add an uploaded photo" on public.photos;
create policy "anyone can add an uploaded photo" on public.photos for insert with check (
  exists (select 1 from storage.objects o where o.bucket_id = 'event-photos' and o.name = path)
  and (thumb_path is null
       or exists (select 1 from storage.objects o where o.bucket_id = 'event-photos' and o.name = thumb_path))
);
