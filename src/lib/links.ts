// Every URL an event has. Paths are relative; prefix window.location.origin for links people copy or scan.
export const eventPath = (slug: string) => `/e/${slug}`;
/** The admin key rides in the fragment, which browsers never send to the server. */
export const adminPath = (slug: string, key?: string) => `/e/${slug}/admin${key ? `#key=${key}` : ""}`;

/** "Supabase Builder Day 2026!" → "supabase-builder-day-2026" */
export function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
}

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/;
