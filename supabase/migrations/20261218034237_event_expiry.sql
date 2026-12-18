-- Events are temporary: each one, with everyone's answers and links, is deleted 7 days after it
-- is created. Organisers can also delete their event at any time.

-- Existing events get a fresh 7 days from now rather than vanishing the moment this ships.
alter table public.events add column expires_at timestamptz;
update public.events set expires_at = greatest(created_at, now()) + interval '7 days';
alter table public.events
  alter column expires_at set not null,
  alter column expires_at set default now() + interval '7 days';

-- Delete everything that has expired. Participants, connections and keys go with their event (cascade).
create function public.expire_events() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.events where expires_at <= now();
  get diagnostics n = row_count;
  delete from public.rate_limits where at < now() - interval '1 day';
  return n;
end $$;
revoke execute on function public.expire_events() from public, anon, authenticated;

-- Organiser deletes their own event now.
create function public.admin_delete_event(p_slug text, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('admin:ip:' || public.client_ip(), 60, interval '10 minutes');
  if not public.is_event_admin(p_slug, p_key) then raise exception 'not allowed'; end if;
  delete from public.events where slug = p_slug;
  return found;
end $$;
revoke execute on function public.admin_delete_event(text, text) from public;
grant execute on function public.admin_delete_event(text, text) to anon, authenticated;

-- Run the expiry every hour.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('meetgraph-expire-events', '17 * * * *', 'select public.expire_events()');
