# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**MeetGraph**: a live networking graph for events. People join with a name, role, interests and what they're looking for, then appear as nodes on a shared force-directed graph. Built during Supabase Builder Day, a 90-minute buildathon with these constraints:

- **Commit every feature or change as you go.** A repo with only a few commits gets flagged.
- **Supabase must be really used** (Database + Realtime today). Never remove the reads and writes against Supabase.
- **The submitted preview is fixed** (page `<title>`, meta description, `src/app/icon.svg`, and a video of the home page). Don't break the home page or the metadata in `src/app/layout.tsx`.
- Shipping beats ambition. A small feature that works beats a big one that's broken. Keep `main` deployable at all times.

Live: https://meetgraph.vercel.app · Repo: `Greco1899/russell-supabase` (public: never commit secrets).

## Commands

```bash
npm run dev            # local dev at http://localhost:3000
npm run build          # type-check + production build; run before every push
npm run lint
vercel deploy --prod --yes                     # deploy to production (manual; not git-connected)
supabase migration new <name>                  # new migration file in supabase/migrations/
supabase db push --remote -p "$SUPABASE_DB_PASSWORD" --yes   # apply migrations to the linked project
```

There are no tests. Verify with `npm run build`, then check the page in a browser.

Env: `.env.local` (gitignored) holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The same values are set in Vercel for every environment. Supabase project ref: `jycghzsmlwkecusypbbv` (Singapore).

**Next.js 16.5**: APIs differ from older versions. Read `AGENTS.md` and the guides in `node_modules/next/dist/docs/` before using unfamiliar Next APIs.

## Architecture

The app is all client-side, with no API routes or server actions. The browser talks to Supabase directly with the publishable key, and RLS is the only access control.

- `supabase/migrations/`: the schema source of truth. Tables `participants` (name, role, `interests text[]`, looking_for) and `connections` (source → target, unique pair, no self-links). RLS allows anonymous `select` and `insert` only, so **there is no update or delete**. Both tables are in the `supabase_realtime` publication, and any new table that needs live updates must be added there too.
- `src/components/MeetGraph.tsx`: owns all state. It loads both tables once, subscribes to Realtime `INSERT` events, and merges new rows by deduplicating on `id`, because an optimistic local insert and its Realtime echo both arrive. It also contains the side panel's three modes: `JoinForm` (not joined), `MePanel` (joined: suggestions), `PersonCard` (a node is selected).
- **Identity** is just the participant `id` in `localStorage` (`meetgraph:me`), with no auth. "Me" means `people.find(p => p.id === meId)`.
- `src/components/Graph.tsx`: renders the `react-force-graph-2d` canvas. Because it touches `window`, it must be loaded with `next/dynamic` and `ssr: false`, and nothing it exports can be imported statically. Shared helpers go in separate modules such as `colors.ts`. Edges are derived and never stored: `met` edges come from `connections`, and `shared` edges are computed pairwise from overlapping interests (case-insensitive), skipped where a `met` edge already exists. Node objects are cached in a ref so the simulation keeps their positions between updates.
- Styling is Tailwind v4 with a dark theme. `.input` is a custom `@utility` in `globals.css`, and node colors come from `colorFor(interest)` in `colors.ts`.

## Working in parallel (several agents at once)

- **Use a separate git worktree per agent** (`git worktree add ../mg-<feature> -b <feature>`), never the shared checkout. Copy `.env.local` into the new worktree, because it's gitignored.
- **Keep changes in your own files.** Put new UI in a new component under `src/components/` and wire it in with the smallest possible edit to `MeetGraph.tsx`, the hotspot every feature touches.
- **Migrations**: always use `supabase migration new` so the timestamp is unique, and only ever add migrations, never edit one that has been applied. Keep schema changes additive (new tables or nullable columns) so a deployed client never breaks. Only push a migration once it is merged to `main`.
- **Integrate**: commit small, then `git fetch && git rebase origin/main`, then `npm run build`, then fast-forward `main` and push. If the rebase conflicts in `MeetGraph.tsx`, keep both sides' features.
- **Deploying is manual and uploads your working tree.** Only deploy from an up-to-date `main` checkout (after `git pull`), or you'll overwrite other agents' work in production.
- End commit messages with the `Co-Authored-By` trailer this session requires.
