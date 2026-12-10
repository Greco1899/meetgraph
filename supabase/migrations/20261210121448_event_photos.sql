insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos', 'event-photos', true, 6291456,
        array['image/jpeg', 'image/png', 'image/webp']);

create policy "Browse event photos" on storage.objects for select to anon, authenticated
using (bucket_id = 'event-photos');

create policy "Contribute event photos" on storage.objects for insert to anon, authenticated
with check (bucket_id = 'event-photos' and name ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$');
