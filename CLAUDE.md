# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**MeetGraph**: a live networking graph for events. People scan a QR code, answer 8 quick questions, and appear on a shared force-directed graph linked to **topic nodes** (From / Uses / Into / Works as / Working on). `PRODUCT.md` (untracked, owned by the user) holds the product principles; the **Dracula PRO palette is required**, so use the `dp-*` Tailwind colors / `DP` constants and never invent hexes. Built during Supabase Builder Day, a 90-minute buildathon with these constraints:

- **Commit every feature or change as you go.** A repo with only a few commits gets flagged.
- **Supabase must be really used** (Database + Realtime today). Never remove the reads and writes against Supabase.
- **The submitted preview is fixed** (page `<title>`, meta description, `src/app/icon.svg`, and a video of the home page). Don't break the home page or the metadata in `src/app/layout.tsx`.
- Shipping beats ambition. A small feature that works beats a big one that's broken. Keep `main` deployable at all times.

Live: https://meetgraph.vercel.app · Repo: `Greco1899/meetgraph` (public: never commit secrets; moved from `Greco1899/russell-supabase`).

## Commands

```bash
npm run dev            # local dev at http://localhost:3000
npm run build          # type-check + production build; run before every push
npm run lint
vercel deploy --prod --yes                     # deploy to production (manual; not git-connected)
supabase migration new <name> </dev/null       # new migration file; </dev/null or it hangs reading stdin
supabase db push --remote -p "$SUPABASE_DB_PASSWORD" --yes   # apply migrations to the linked project
```

There are no tests. Verify with `npm run build`, then check the page in a browser.

Env: `.env.local` (gitignored) holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The same values are set in Vercel for every environment. Supabase project ref: `jycghzsmlwkecusypbbv` (Singapore).

**Next.js 16.5**: APIs differ from older versions. Read `AGENTS.md` and the guides in `node_modules/next/dist/docs/` before using unfamiliar Next APIs.

## Architecture

The app is all client-side, with no API routes or server actions. The browser talks to Supabase directly with the publishable key, and RLS is the only access control.

- `supabase/migrations/`: the schema source of truth. Tables `participants` and `connections`. The `participants` answers are: `name` (only required field), `country` (→ From topic), `keyboard`, `agents[]`, `into_topics[]` (≤3), `role` (free text) + derived `works_as[]`, `working_on` + reviewed `working_on_topics[]`, and `linkedin` (DB-checked `https://…linkedin.com/in/…`). Legacy `interests[]`/`looking_for` are still read as Into topics. `connections` (source → target, unique pair, no self-links). RLS allows anonymous `select` and `insert` only, so **there is no update or delete**. Both tables are in the `supabase_realtime` publication, and any new table that needs live updates must be added there too.
- `src/components/MeetGraph.tsx`: owns all state. It loads both tables once, subscribes to Realtime `INSERT` events, and merges new rows by deduplicating on `id`, because an optimistic local insert and its Realtime echo both arrive. It also contains the side panel's three modes: `JoinForm` (not joined), `MePanel` (joined: suggestions), `PersonCard` (a node is selected).
- `src/lib/topics.ts`: all question options and the topic model. `participantTopics(p)` turns a row into `{kind,label,key}` topics, and it's the only place that does, so the graph, suggestions and cards all use it. `matchRoles` (role ontology → Works as) and `suggestBuildingTopics` (keyword ontology plus a fallback for Working on) are regex tables you can extend. `keyboard` and `linkedin` are profile-only and never topics or graph nodes. LinkedIn shows only on an opened `PersonCard`.
- `src/components/JoinForm.tsx`: the 8 questions. The two "not yet" agent answers are mutually exclusive with the rest; Into locks at 3; role is capped at 5 words; Working-on topics are shown as toggle chips for review before saving.
- **Demo profiles** (`src/lib/demo.ts`): 18 made-up people with `demo: true`, merged into `people` client-side and never stored. They show only while fewer than `DEMO_UNTIL` (10) real people have joined. Anything that counts or matches real people must skip `p.demo` (suggestions, "We met", header count). Node shapes: circle = person, triangle = topic, square = demo profile (all solid).
- **Identity** is just the participant `id` in `localStorage` (`meetgraph:me`), with no auth. "Me" means `people.find(p => p.id === meId)`.
- `src/components/JoinQR.tsx`: the scan-to-join QR (desktop only, click to show it full screen for the projector). It encodes `window.location.origin`.
- `src/components/Graph.tsx`: renders the `react-force-graph-2d` canvas. Because it touches `window`, it must be loaded with `next/dynamic` and `ssr: false`, and nothing it exports can be imported statically. Shared helpers go in separate modules such as `colors.ts`. Two kinds of nodes: people (solid circles; demo profiles are solid squares), and topics (solid triangles) (`t:<kind>:<label>`, colored by kind). Edges are derived and never stored: person→topic edges come from `participantTopics`, and person↔person `met` edges come from `connections`. Once there are 12 or more people, topics with only one person are hidden. Node objects are cached in a ref so the simulation keeps their positions between updates.
- **Photo pool** (`/photos`, `src/components/PhotoPool.tsx`, `PhotoViewer.tsx`, `src/lib/photos.ts`): files go to the public Storage bucket `event-photos` (anonymous read and upload only; names must be `<uuid>.jpg|png|webp`, ≤6 MB), and each gets a row in the `photos` table (Realtime, select and insert only; a row may only point at a file that exists in the bucket). The browser re-encodes every upload as a ≤1600px JPEG plus a 480px thumbnail (`thumb_path`, nullable; the grid falls back to `path` for older rows) first, and credits it to the local `meetgraph:me` participant if there is one. Linked from the home header.
- Styling is Tailwind v4 with a dark theme. `.input` is a custom `@utility` in `globals.css`, and node colors come from `colorFor(interest)` in `colors.ts`.

## Working in parallel (several agents at once)

- **Use a separate git worktree per agent** (`git worktree add ../mg-<feature> -b <feature>`), never the shared checkout. Copy `.env.local` and `supabase/.temp/` (the linked project) into it, because both are gitignored, then run `npm ci`. Don't symlink `node_modules`, because Turbopack fails with "Could not find the Next.js package".
- **Keep changes in your own files.** Put new UI in a new component under `src/components/` and wire it in with the smallest possible edit to `MeetGraph.tsx`, the hotspot every feature touches.
- **Migrations**: always use `supabase migration new` so the timestamp is unique, and only ever add migrations, never edit one that has been applied. Keep schema changes additive (new tables or nullable columns) so a deployed client never breaks. Only push a migration once it is merged to `main`.
- Run `npx eslint src` as well as `npm run build`: the build doesn't run lint, and React Compiler rules (no refs or setState during render or in effects, so use `useSyncExternalStore` for `localStorage`/`window`) only show up there.
- **Integrate**: commit small, then `git fetch && git rebase origin/main`, then `npm run build`, then fast-forward `main` and push. If the rebase conflicts in `MeetGraph.tsx`, keep both sides' features.
- **Deploying is manual and uploads your working tree.** Only deploy from an up-to-date `main` checkout (after `git pull`), or you'll overwrite other agents' work in production.
- End commit messages with the `Co-Authored-By` trailer this session requires.
