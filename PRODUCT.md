# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Members of the public attending a live event (a meetup, conference, class or similar gathering). They arrive on their phone by scanning a QR code at the venue, enter a few details about themselves, and join that event's graph. Their job: find out who else in the room they have something in common with, and use that to start conversations.

## Product Purpose

Find and visualise connections between people at a live event. Each attendee becomes a node; links appear automatically between people whose entered details match (shared interests or tags). Success means an attendee can join in under a minute from a QR scan and immediately see who they are connected to and why.

## Positioning

Joining is one scan, not an app download or account setup, and the connections are computed from what people entered, so the graph is useful the moment it has a handful of attendees. Each event gets its own graph.

## Operating Context

- Entry is a QR code displayed or printed at the event; the scan opens the join flow on the attendee's phone.
- Usage happens standing up, mid-event, one-handed, on varied phones and venue network conditions.
- Graphs are scoped per event.

## Capabilities and Constraints

- Stack: Next.js (App Router, `src/app`), Tailwind CSS v4, Supabase (`@supabase/supabase-js`) for data, `react-force-graph-2d` for the graph rendering.
- Mobile first: the join flow and the graph view must work well on a phone before anything else.
- Links are derived from shared interests/tags in attendee details, not from people picking each other.
- Open decisions (not yet confirmed, do not assume):
  - Exactly which details attendees enter, and which are shown publicly to others.
  - Whether attendees need an account or sign-in, or join anonymously per event.
  - How events are created and who runs them (organiser tools, admin).
  - Whether a large shared screen at the venue shows the whole graph.
  - Data retention after an event ends, and consent/privacy wording.
  - Product name.

## Brand Commitments

- Colour palette: Dracula PRO is required (use the `dracula-pro` skill for exact values). Treat it as binding.

## Evidence on Hand

None yet. The app is an unmodified Next.js scaffold. No real event data, attendees, testimonials, partner logos or usage numbers exist; future work must not invent them.

## Product Principles

1. Scan to joined in under a minute: every extra field or step must justify itself.
2. Show why people are connected, not just that they are: the shared interest is the conversation starter.
3. Phone first, in a busy room: legible at arm's length, usable one-handed, tolerant of slow networks.
4. People's details are theirs: collect only what powers connections, and be clear about what others can see.
