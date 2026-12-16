# MeetGraph

A live networking graph for events. Organisers create an event and put its QR code up; attendees scan, answer a few quick questions, and appear on a shared graph linked to the people they have something in common with.

- **No app, no accounts.** Joining is a scan and a short form. Each person can remove themselves from the phone they joined on.
- **Questions you control.** Every event starts on an event-agnostic starter set (what you do, where you're from, what you're into, what you're working on, what you're here for, a profile link). Organisers can reword, reorder, remove, or add their own, or pick from ready-made extras.
- **Organiser page.** A private link to share the event, edit questions, and remove people.

Live at https://meetgraph.vercel.app.

## Stack

Next.js 16 (App Router), Tailwind CSS v4, Supabase (Postgres, Realtime, RLS and RPCs), `react-force-graph-2d`.

## Run it locally

```bash
npm ci
supabase start          # needs Docker; applies supabase/migrations
# put the local API URL and publishable key from `supabase status` into .env.local:
#   NEXT_PUBLIC_SUPABASE_URL=...
#   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
npm run dev
```

Open http://localhost:3000, create an event, and open its link on your phone.

See `CLAUDE.md` for architecture notes.
