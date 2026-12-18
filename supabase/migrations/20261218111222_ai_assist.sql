-- AI help for organisers: suggested questions and tidied topics.
-- The model is called from the ai-assist Edge Function (it holds the OpenRouter key). The function asks
-- ai_take_quota before every call; quotas keep the whole app inside OpenRouter's free tier (50 requests a day).

-- Topic merges an organiser approved: { "<topic key>": "<canonical label>" }, e.g. { "role:swe": "Engineer" }.
-- Keys are topicKey(kind, label) from src/lib/topics.ts. Null means none.
alter table public.events add column topic_aliases jsonb;

create function public.admin_set_topic_aliases(p_slug text, p_key text, p_aliases jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hit_rate_limit('admin:ip:' || public.client_ip(), 60, interval '10 minutes');
  if not public.is_event_admin(p_slug, p_key) then raise exception 'not allowed'; end if;
  if p_aliases is not null and (
    jsonb_typeof(p_aliases) <> 'object'
    or (select count(*) from jsonb_each(p_aliases)) > 500
    or exists (select 1 from jsonb_each(p_aliases) e
               where length(e.key) > 120 or jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') not between 1 and 40)
  ) then raise exception 'invalid topic merges'; end if;
  update public.events set topic_aliases = p_aliases where slug = p_slug;
  return found;
end $$;
revoke execute on function public.admin_set_topic_aliases(text, text, jsonb) from public;
grant execute on function public.admin_set_topic_aliases(text, text, jsonb) to anon, authenticated;

-- One AI call's worth of quota. Only the Edge Function (service role) can call it; it passes the caller's IP
-- from the request it received. Per IP 20 a day, per event 10 a day, 24 a day for the whole app (each call
-- may try two free models, so 48 OpenRouter requests at most).
create function public.ai_take_quota(p_slug text, p_key text, p_ip text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ev uuid;
begin
  perform public.hit_rate_limit('admin:ip:' || p_ip, 60, interval '10 minutes');
  if not public.is_event_admin(p_slug, p_key) then raise exception 'not allowed'; end if;
  select id into ev from public.events where slug = p_slug;
  begin
    perform public.hit_rate_limit('ai:ip:' || p_ip, 20, interval '1 day');
    perform public.hit_rate_limit('ai:event:' || ev, 10, interval '1 day');
  exception when sqlstate 'MG429' then
    raise exception 'You''ve used today''s 10 AI suggestions for this event. Try again tomorrow.' using errcode = 'MG429';
  end;
  begin
    perform public.hit_rate_limit('ai:all', 24, interval '1 day');
  exception when sqlstate 'MG429' then
    raise exception 'The AI helper has reached its free daily limit. Try again tomorrow.' using errcode = 'MG429';
  end;
  return true;
end $$;
revoke execute on function public.ai_take_quota(text, text, text) from public, anon, authenticated;
grant execute on function public.ai_take_quota(text, text, text) to service_role;
