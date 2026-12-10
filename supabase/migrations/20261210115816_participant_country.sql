-- Question: "Which country are you from?" Optional, shown as a "From" topic on the graph.
alter table public.participants
  add column if not exists country text check (char_length(country) between 1 and 40);
