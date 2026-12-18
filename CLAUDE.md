# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**MeetGraph**: a live networking graph for events, for any organiser. An organiser creates an event on the home page and gets an attendee link plus a secret organiser link. Attendees scan the event's QR code, answer the event's questions, and appear on a shared force-directed graph linked through **topic nodes** (one kind per topic question: "Works as", "From", "Into"…). `PRODUCT.md` (untracked, owned by the user) holds the product principles; the **Dracula PRO palette is required** (Base for dark, Alucard for light), so use the `dp-*` Tailwind colors / `colors.ts` palettes and never invent hexes.

It started at Supabase Builder Day; that event still exists as `/e/supabase-builder-day` and holds the original attendees.

Live: https://meetgraph.vercel.app · Repo: `Greco1899/meetgraph` (public: never commit secrets).

## Commands

```bash
npm run dev            # local dev at http://localhost:3000
npm run build          # type-check + production build; run before every push
npm run lint
vercel deploy --prod --yes                     # deploy to production (manual; not git-connected)
supabase migration new <name> </dev/null       # new migration file; </dev/null or it hangs reading stdin
# Linking pins local image versions in supabase/.temp/*-version; if `supabase start` can't find an image, move that file aside.
supabase db push --remote -p "$SUPABASE_DB_PASSWORD" --yes   # apply migrations to the linked project
```

There are no tests. Verify with `npm run build`, then check the page in a browser.

Env: `.env.local` (gitignored) holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The same values are set in Vercel for every environment. Supabase project ref: `jycghzsmlwkecusypbbv` (Singapore).

**Next.js 16.5**: APIs differ from older versions. Read `AGENTS.md` and the guides in `node_modules/next/dist/docs/` before using unfamiliar Next APIs.

## Architecture

The app is client-side apart from server-rendered event lookups (`src/lib/events.ts`, `"use cache"`, for page metadata). There are no API routes or server actions. The browser talks to Supabase directly with the publishable key; RLS and `security definer` RPCs are the only access control.

- **Routes**: `/` landing page + create-event form (`CreateEvent.tsx`). `/e/[slug]` the event graph (`MeetGraph.tsx`). `/e/[slug]/admin` the organiser page (`EventAdmin.tsx`, `QuestionEditor.tsx`). Paths live in `src/lib/links.ts`.
- `supabase/migrations/`: the schema source of truth. `events` (slug, name, `questions jsonb` — null means the starter set), `participants` (`event_id`, `name`, `answers jsonb` keyed by question id; older columns like `role`, `country`, `into_topics`, `works_as`, `working_on*`, `linkedin` are legacy and read through `answersOf()`), `connections` (source → target in one event). Secrets are only stored hashed, in `event_admin_keys` and `participant_keys`, which have RLS and no policies. Anonymous clients can `select` everything except those and `rate_limits`, and write only through RPCs: `create_event`, `join_event`, `leave_event` (self-removal with the participant key), `is_event_admin`, `admin_set_questions`, `admin_remove_participant`, `admin_delete_event`. `connections` still allows direct inserts within an event. `reset_admin_key(slug)` is SQL-editor-only. Tables needing live updates must be in the `supabase_realtime` publication.
- **Questions** (`src/lib/questions.ts`): `STARTER_QUESTIONS` (event-agnostic default) and `QUESTION_LIBRARY` (one-tap extras). Types: `text` (optional `tagger` roles/projects suggests topics), `one`, `many` (`max`, `other`), `link` (https only; render through `safeHref`). `topic: true` makes answers into graph nodes. Name is always asked first and is not a question. A question's `id` and type are fixed once created; answers are keyed by id.
- `src/lib/topics.ts`: `participantTopics(p, questions)` is the only place answers become `{kind,label,key}` topics (`kind` = question id), so graph, suggestions and cards agree. `matchRoles` and `suggestBuildingTopics` are regex ontologies behind the text taggers. `src/components/kinds.ts` gives each topic question a color and shape in question order.
- `src/components/MeetGraph.tsx`: owns the event's state. Loads participants, connections and fresh questions for its `event.id`, subscribes to Realtime (INSERT filtered by `event_id`, DELETE by id, event UPDATE for question edits), and merges rows by `id` because an optimistic insert and its echo both arrive. Side panel modes: `JoinForm` (built from the questions), `MePanel` (suggestions + "Remove me"), `PersonCard`, `TopicCard`. The panel is `SidePanel.tsx`: a column on laptops, a bottom sheet over a full-screen graph on phones (peek row → open; tapping a node opens it at half height). Phones get a one-line top bar and a "Key" button for the legend.
- **Demo profiles** (`src/lib/demo.ts`): 10 made-up people who answer the event's current questions (`demoPeople(questions)`), client-only, shown until `DEMO_UNTIL` (5) real people join. The landing page (`LandingDemo.tsx`) shows the same people with the starter questions and lets a visitor add themselves locally; nothing is saved. Anything that counts or matches real people must skip `p.demo`.
- **Identity** (`src/lib/identity.ts`): per event in localStorage, `meetgraph:event:<slug>` = `{id, key}`; organiser keys at `meetgraph:admin:<slug>`. The organiser link carries its key in the URL fragment (`/e/<slug>/admin#key=…`). No accounts.
- `src/components/JoinQR.tsx`: the scan-to-join QR for the event URL (desktop corner on the graph; inline on the admin page).
- `src/components/Graph.tsx`: renders the `react-force-graph-2d` canvas. Because it touches `window`, it must be loaded with `next/dynamic` and `ssr: false`, and nothing it exports can be imported statically. People are circles; topic nodes take their kind's shape and color. Edges are derived and never stored, except `met` links from `connections`. Once there are 12 or more people, topics with only one person are hidden. Node objects are cached so positions survive updates.
- Styling is Tailwind v4. **Light/dark**: Dracula PRO Base (dark) and Alucard (light). `globals.css` defines raw `--dp-*` variables per theme (`:root` and `:root[data-theme="light"]`) and maps the `dp-*` Tailwind colours onto them. `THEME_SCRIPT` (`src/lib/theme-script.ts`) sets `<html data-theme>` before paint from localStorage `meetgraph:theme` or the device setting; `ThemeToggle` switches it. In HTML use the `dp-*` classes, or `VARS` / `mix()` from `colors.ts` for colours built in code (use `var(--dp-*)`, never `var(--color-dp-*)`, which Tailwind drops when unused). The graph canvas needs hexes: `usePalette()` gives the current theme's, and `kindStyles(questions, palette)` takes either. The QR code stays dark-on-light (`DP` = Base) in both themes. `.input`, `tinted` (a card washed in `--accent`) and `hero-glow` are custom `@utility`s in `globals.css`. The logo is `Logo.tsx` (same mark as `public/meetgraph.svg`, also `src/app/icon.svg`).
- **AI helper** (organisers only): `supabase/functions/ai-assist` (Deno Edge Function, deployed with `supabase functions deploy ai-assist --no-verify-jwt`) calls OpenRouter's free models (`openrouter/free`; secrets `OPENROUTER_API_KEY`, optional `OPENROUTER_MODEL`, `ALLOWED_ORIGINS`). Two actions: suggest questions from an event description (`AiQuestions.tsx` in the question editor) and propose topic merges (`TopicTidy.tsx`, saved as `events.topic_aliases` via `admin_set_topic_aliases`; `participantTopics(p, questions, aliases)` applies them). Before each call it runs `ai_take_quota` (service role only): admin key, 10 calls/event/day, 20/IP/day, 24/day app-wide, so two attempts per call stay under OpenRouter's 50 free requests a day. Output is parsed against a fixed shape; nothing is saved without the organiser. Only topic labels are sent, never names or links. Client wrapper: `src/lib/ai.ts`.
- **Events are temporary.** `events.expires_at` defaults to 7 days after creation; a pg_cron job (`meetgraph-expire-events`, hourly) runs `expire_events()`, which deletes expired events (participants, connections and keys cascade) and old `rate_limits` rows. Organisers can delete sooner with `admin_delete_event`. Open event pages switch to an "ended" screen on the event's Realtime DELETE. Show dates with `LocalDate` (browser-only, so no hydration mismatch).
- **Rate limits** live in the database (`rate_limits` table, `hit_rate_limit()`, insert triggers on `events`, `participants`, `connections`, plus checks in the admin and leave RPCs), keyed per client IP (`client_ip()`) and per event. A refusal raises SQLSTATE `MG429` with a human message; show it with `limitMessage(error)`. Events cap at 2000 people.

## Working in parallel (several agents at once)

- **Use a separate git worktree per agent** (`git worktree add ../mg-<feature> -b <feature>`), never the shared checkout. Copy `.env.local` and `supabase/.temp/` (the linked project) into it, because both are gitignored, then run `npm ci`. Don't symlink `node_modules`, because Turbopack fails with "Could not find the Next.js package".
- **Keep changes in your own files.** Put new UI in a new component under `src/components/` and wire it in with the smallest possible edit to `MeetGraph.tsx`, the hotspot every feature touches.
- **Migrations**: always use `supabase migration new` so the timestamp is unique, and only ever add migrations, never edit one that has been applied. Keep schema changes additive (new tables or nullable columns) so a deployed client never breaks. Only push a migration once it is merged to `main`. Test locally first: `supabase start` (Docker) applies every migration to a local stack; point `.env.local` at it.
- Run `npx eslint src` as well as `npm run build`: the build doesn't run lint, and React Compiler rules (no refs or setState during render or in effects, so use `useSyncExternalStore` for `localStorage`/`window`) only show up there.
- **Integrate**: commit small, then `git fetch && git rebase origin/main`, then `npm run build`, then fast-forward `main` and push. If the rebase conflicts in `MeetGraph.tsx`, keep both sides' features.
- **Deploying is manual and uploads your working tree.** Only deploy from an up-to-date `main` checkout (after `git pull`), or you'll overwrite other agents' work in production.
- End commit messages with the `Co-Authored-By` trailer this session requires.
