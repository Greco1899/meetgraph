-- Seven-question profile. All additive; only name stays required.
alter table public.participants
  add column keyboard text check (keyboard in ('must-have', 'meh')),
  add column agents text[] not null default '{}',
  add column into_topics text[] not null default '{}' check (cardinality(into_topics) <= 3),
  add column works_as text[] not null default '{}',
  add column working_on text check (char_length(working_on) <= 80),
  add column working_on_topics text[] not null default '{}',
  add column linkedin text check (linkedin is null or linkedin ~* '^https://(www\.)?linkedin\.com/in/[^/?#[:space:]]+/?$');
