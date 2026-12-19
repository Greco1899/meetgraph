<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="public/meetgraph-white.svg">
    <img src="public/meetgraph.svg" width="96" height="96" alt="MeetGraph logo">
  </picture>
</p>

<h1 align="center">MeetGraph</h1>

<p align="center">Turn a room of strangers into conversations.<br>
<a href="https://meetgraph.vercel.app">meetgraph.vercel.app</a></p>

<p align="center">
  <img src="docs/screenshot.webp" alt="The MeetGraph front page: a live graph of people linked by shared topics such as Startups, Make friends and Engineer" width="100%">
</p>

A live networking graph for events. Organisers create an event and put its QR code up; attendees scan, answer a few quick questions, and appear on a shared graph linked to the people they have something in common with.

- **No app, no accounts.** Joining is a scan and a short form. Each person can remove themselves from the phone they joined on.
- **Questions you control.** Every event starts on an event-agnostic starter set (what you do, where you're from, what you're into, what you're working on, what you're here for, a profile link). Organisers can reword, reorder, remove, or add their own, or pick from ready-made extras.
- **Organiser page.** A private link to share the event, edit questions, tidy topics, and remove people.
- **AI help for organisers.** Describe your event to get suggested questions, and merge duplicate topics ("SWE", "Software Eng" → "Engineer") so the right people link up. Runs on free models, with daily limits.
- **Temporary by design.** Events and everything in them are deleted after 7 days, or sooner by the organiser.
- **Light and dark.** Dracula PRO colours, following your device or the toggle.

## How Supabase is used

MeetGraph has no backend server of its own. The browser talks to Supabase directly with the public (publishable) key, and the database is where every rule lives.

| Supabase feature | What it does here |
|---|---|
| **Postgres** | Three tables: `events` (name, slug, questions, topic merges, expiry), `participants` (a name plus answers as `jsonb`, keyed by question id) and `connections` ("we met" links). The schema lives in `supabase/migrations/`. |
| **Row Level Security** | Anyone can read an event's graph. Nobody can write to a table directly, except `connections` within one event. Secret tables (hashed organiser and participant keys, rate-limit counters) have RLS on and no policies, so the API can't touch them at all. |
| **RPCs (`security definer` functions)** | Every write goes through a function that checks a key: `create_event`, `join_event`, `leave_event`, `is_event_admin`, `admin_set_questions`, `admin_set_topic_aliases`, `admin_remove_participant`, `admin_delete_event`. Keys are random and stored only as SHA-256 hashes. The organiser's key travels in the URL fragment, so it never reaches a server log. |
| **Realtime** | The graph page subscribes to its event's inserts and deletes. New people pop onto every screen at once, question edits reach open join forms, and an open page switches to an "event ended" screen when the event is deleted. |
| **Rate limits in SQL** | A `rate_limits` table and `hit_rate_limit()` cap joins, "we met" links, new events and organiser actions, per client IP and per event. Insert triggers and the RPCs call it, so the limits hold whoever calls the API. Refusals use a custom SQLSTATE (`MG429`) that the UI turns into a friendly message. |
| **pg_cron** | An hourly job runs `expire_events()`, which deletes events past their 7-day expiry. Participants, connections and keys go with them by cascade. |
| **Edge Functions** | `supabase/functions/ai-assist` holds the OpenRouter key and calls free models for the organiser's AI help. Before each call, `ai_take_quota()` (callable only by the service role) checks the organiser key and enforces daily limits: per event, per IP and for the whole app. |

See `CLAUDE.md` for architecture notes.
