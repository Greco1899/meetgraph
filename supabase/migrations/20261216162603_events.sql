-- Many events, each with its own graph and its own questions.
-- Organisers create an event with create_event() and get back a secret admin key, shown once.
-- questions is null until the organiser edits them; the app then uses its built-in starter set.
-- Answers are a JSON object keyed by question id, so rewording a question keeps the answers.
-- Attendees get a private key when they join, so they can remove themselves later.
-- Keys are stored only as SHA-256 hashes, in tables nobody can read through the API.
-- Additive: existing rows move into the Supabase Builder Day event, and event_id defaults to it,
-- so a client that doesn't know about events yet keeps writing to that event.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  questions jsonb check (questions is null or (jsonb_typeof(questions) = 'array'
    and jsonb_array_length(questions) <= 12 and pg_column_size(questions) < 16000)),
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;
create policy "anyone can read events" on public.events for select using (true);
-- No insert policy: events are only created through create_event().

insert into public.events (id, slug, name, created_at)
values ('b17d0a7e-5b0a-4d1e-9c1a-000000000001', 'supabase-builder-day', 'Supabase Builder Day', '2026-12-10');

-- Each existing table gets an event, backfilled to Builder Day.
alter table public.participants
  add column event_id uuid not null default 'b17d0a7e-5b0a-4d1e-9c1a-000000000001' references public.events(id) on delete cascade;
alter table public.connections
  add column event_id uuid not null default 'b17d0a7e-5b0a-4d1e-9c1a-000000000001' references public.events(id) on delete cascade;
alter table public.participants
  add column answers jsonb not null default '{}'
  check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 8000);

create index participants_event on public.participants (event_id, created_at);
create index connections_event on public.connections (event_id);

-- "We met" links stay inside one event.
drop policy "anyone can connect" on public.connections;
create policy "anyone can connect within an event" on public.connections for insert with check (
  exists (select 1 from public.participants s where s.id = source and s.event_id = connections.event_id)
  and exists (select 1 from public.participants t where t.id = target and t.event_id = connections.event_id)
);

alter publication supabase_realtime add table public.events;

-- Secret keys. RLS on with no policies: the API can never read or write these tables directly.
create table public.event_admin_keys (
  event_id uuid primary key references public.events(id) on delete cascade,
  key_hash bytea not null
);
alter table public.event_admin_keys enable row level security;

create table public.participant_keys (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  key_hash bytea not null
);
alter table public.participant_keys enable row level security;

create function public.key_hash(k text) returns bytea
language sql immutable set search_path = '' as $$ select extensions.digest(k, 'sha256') $$;

-- Create an event. Returns its slug and the admin key, which is never stored in the clear.
create function public.create_event(p_name text, p_slug text)
returns table (slug text, admin_key text)
language plpgsql security definer set search_path = '' as $$
declare
  ev uuid;
  k text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into public.events (name, slug) values (btrim(p_name), lower(btrim(p_slug))) returning id into ev;
  insert into public.event_admin_keys (event_id, key_hash) values (ev, public.key_hash(k));
  return query select e.slug, k from public.events e where e.id = ev;
end $$;

-- For the SQL editor only: issue a new admin key for an event (e.g. the Builder Day event, which has none).
create function public.reset_admin_key(p_slug text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ev uuid;
  k text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  select id into ev from public.events where slug = p_slug;
  if ev is null then raise exception 'no event %', p_slug; end if;
  insert into public.event_admin_keys (event_id, key_hash) values (ev, public.key_hash(k))
  on conflict (event_id) do update set key_hash = excluded.key_hash;
  return k;
end $$;

create function public.is_event_admin(p_slug text, p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e join public.event_admin_keys a on a.event_id = e.id
    where e.slug = p_slug and a.key_hash = public.key_hash(p_key)
  )
$$;

-- Join an event with a name and answers; p_key is a client-made secret that later lets this person remove themselves.
create function public.join_event(p_slug text, p_name text, p_answers jsonb, p_key text)
returns public.participants
language plpgsql security definer set search_path = '' as $$
declare
  ev uuid;
  r public.participants;
begin
  if char_length(p_key) < 32 then raise exception 'key too short'; end if;
  select id into ev from public.events where slug = p_slug;
  if ev is null then raise exception 'no event %', p_slug; end if;
  insert into public.participants (event_id, name, answers)
  values (ev, btrim(p_name), coalesce(p_answers, '{}'))
  returning * into r;
  insert into public.participant_keys (participant_id, key_hash) values (r.id, public.key_hash(p_key));
  return r;
end $$;

-- Remove yourself: your profile and your "met" links go.
create function public.leave_event(p_participant uuid, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.participants p
  using public.participant_keys k
  where p.id = p_participant and k.participant_id = p.id and k.key_hash = public.key_hash(p_key);
  return found;
end $$;

-- Organiser moderation: remove a person (with their links) from their own event.
create function public.admin_remove_participant(p_slug text, p_key text, p_participant uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_event_admin(p_slug, p_key) then raise exception 'not allowed'; end if;
  delete from public.participants p using public.events e
  where p.id = p_participant and p.event_id = e.id and e.slug = p_slug;
  return found;
end $$;

-- Replace the event's questions; null goes back to the app's starter set.
create function public.admin_set_questions(p_slug text, p_key text, p_questions jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_event_admin(p_slug, p_key) then raise exception 'not allowed'; end if;
  update public.events set questions = p_questions where slug = p_slug;
  return found;
end $$;

revoke execute on function public.key_hash(text), public.reset_admin_key(text) from public, anon, authenticated;
revoke execute on function
  public.create_event(text, text), public.is_event_admin(text, text), public.join_event(text, text, jsonb, text),
  public.leave_event(uuid, text), public.admin_remove_participant(text, text, uuid), public.admin_set_questions(text, text, jsonb)
  from public;
grant execute on function
  public.create_event(text, text), public.is_event_admin(text, text), public.join_event(text, text, jsonb, text),
  public.leave_event(uuid, text), public.admin_remove_participant(text, text, uuid), public.admin_set_questions(text, text, jsonb)
  to anon, authenticated;
