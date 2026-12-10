create table public.participants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  role text check (char_length(role) <= 80),
  interests text[] not null default '{}',
  looking_for text check (char_length(looking_for) <= 120),
  created_at timestamptz not null default now()
);

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  source uuid not null references public.participants(id) on delete cascade,
  target uuid not null references public.participants(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (source <> target),
  unique (source, target)
);

alter table public.participants enable row level security;
alter table public.connections enable row level security;

create policy "anyone can read participants" on public.participants for select using (true);
create policy "anyone can join" on public.participants for insert with check (true);
create policy "anyone can read connections" on public.connections for select using (true);
create policy "anyone can connect" on public.connections for insert with check (true);

alter publication supabase_realtime add table public.participants, public.connections;
