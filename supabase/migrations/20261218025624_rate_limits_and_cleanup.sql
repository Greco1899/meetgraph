-- Rate limits on every anonymous write, and removal of the retired photo pool.
-- Apply together with (or after) the deploy of the events client: it closes the direct participant
-- insert the pre-events client used.

-- 1. Rate limits -------------------------------------------------------------------------------
-- A sliding window per key. Keys are per client IP and per event, so one noisy phone can't fill an
-- event, and many phones behind one venue Wi-Fi address still fit comfortably.

create table public.rate_limits (
  key text not null,
  at timestamptz not null default now()
);
create index rate_limits_key_at on public.rate_limits (key, at);
alter table public.rate_limits enable row level security; -- no policies: the API can't touch it

-- The caller's IP as Supabase's edge saw it. Cloudflare's header can't be set by the client; the last
-- X-Forwarded-For hop is the one the platform added. 'unknown' outside the API (SQL editor, migrations).
create function public.client_ip() returns text
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(current_setting('request.headers', true)::json ->> 'cf-connecting-ip', ''),
    nullif(btrim(reverse(split_part(reverse(current_setting('request.headers', true)::json ->> 'x-forwarded-for'), ',', 1))), ''),
    'unknown')
$$;

-- Count this action against a window; refuse with SQLSTATE MG429 once it is over the limit.
create function public.hit_rate_limit(p_key text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.rate_limits where key = p_key and at < now() - p_window;
  select count(*) into n from public.rate_limits where key = p_key;
  if n >= p_max then
    raise exception 'Too many requests. Wait a few minutes and try again.' using errcode = 'MG429';
  end if;
  insert into public.rate_limits (key) values (p_key);
end $$;

-- Events: 10 an hour per IP, 200 an hour overall.
create function public.limit_event_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('event:ip:' || public.client_ip(), 10, interval '1 hour');
  perform public.hit_rate_limit('event:all', 200, interval '1 hour');
  return new;
end $$;
create trigger limit_event_insert before insert on public.events
  for each row execute function public.limit_event_insert();

-- Joins: 40 per 10 minutes per IP, 300 per 10 minutes per event, 2000 people per event.
create function public.limit_participant_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('join:ip:' || public.client_ip(), 40, interval '10 minutes');
  perform public.hit_rate_limit('join:event:' || new.event_id, 300, interval '10 minutes');
  if (select count(*) from public.participants where event_id = new.event_id) >= 2000 then
    raise exception 'This event is full.' using errcode = 'MG429';
  end if;
  return new;
end $$;
create trigger limit_participant_insert before insert on public.participants
  for each row execute function public.limit_participant_insert();

-- "We met" links: 200 per 10 minutes per IP, 1000 per 10 minutes per event.
create function public.limit_connection_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('met:ip:' || public.client_ip(), 200, interval '10 minutes');
  perform public.hit_rate_limit('met:event:' || new.event_id, 1000, interval '10 minutes');
  return new;
end $$;
create trigger limit_connection_insert before insert on public.connections
  for each row execute function public.limit_connection_insert();

-- Organiser actions and self-removal: 60 per 10 minutes per IP (keys are long; this just caps noise).
create or replace function public.admin_set_questions(p_slug text, p_key text, p_questions jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('admin:ip:' || public.client_ip(), 60, interval '10 minutes');
  if not public.is_event_admin(p_slug, p_key) then raise exception 'not allowed'; end if;
  update public.events set questions = p_questions where slug = p_slug;
  return found;
end $$;

create or replace function public.admin_remove_participant(p_slug text, p_key text, p_participant uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('admin:ip:' || public.client_ip(), 60, interval '10 minutes');
  if not public.is_event_admin(p_slug, p_key) then raise exception 'not allowed'; end if;
  delete from public.participants p using public.events e
  where p.id = p_participant and p.event_id = e.id and e.slug = p_slug;
  return found;
end $$;

create or replace function public.leave_event(p_participant uuid, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('leave:ip:' || public.client_ip(), 60, interval '10 minutes');
  delete from public.participants p
  using public.participant_keys k
  where p.id = p_participant and k.participant_id = p.id and k.key_hash = public.key_hash(p_key);
  return found;
end $$;

revoke execute on function public.client_ip(), public.hit_rate_limit(text, int, interval) from public, anon, authenticated;
revoke execute on function public.limit_event_insert(), public.limit_participant_insert(), public.limit_connection_insert()
  from public, anon, authenticated;

-- 2. Joining only through join_event --------------------------------------------------------------
-- The pre-events client inserted participants directly; the events client uses join_event.
drop policy "anyone can join" on public.participants;
alter table public.participants alter column event_id drop default;
alter table public.connections alter column event_id drop default;

-- 3. Retire the photo pool --------------------------------------------------------------------------
-- The table and its rows go here. Files in the event-photos bucket can't be deleted from SQL; empty and
-- delete the bucket through the Storage API (dashboard or service key) after this runs.
drop table public.photos;
drop policy "Browse event photos" on storage.objects;
drop policy "Contribute event photos" on storage.objects;
