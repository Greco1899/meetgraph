import { cacheLife } from "next/cache";
import { supabase, type EventInfo } from "./supabase";

/** Server-side event lookup by slug, cached briefly. Pages re-read questions on the client, so edits show at once. */
export async function getEvent(slug: string): Promise<EventInfo | null> {
  "use cache";
  cacheLife("minutes");
  if (!/^[a-z0-9-]{3,48}$/.test(slug)) return null;
  const { data } = await supabase.from("events").select("id, slug, name, questions, topic_aliases, expires_at, created_at").eq("slug", slug).maybeSingle<EventInfo>();
  return data;
}
