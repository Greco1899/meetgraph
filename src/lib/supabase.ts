import { createClient } from "@supabase/supabase-js";
import type { Answers, LegacyColumns, Question } from "./questions";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);

export type EventInfo = {
  id: string;
  slug: string;
  name: string;
  /** null until the organiser edits the questions: the app's starter set applies. */
  questions?: Question[] | null;
  /** Topic merges the organiser approved (topic key → label). */
  topic_aliases?: Record<string, string> | null;
  /** When the event and everything in it is deleted automatically. */
  expires_at: string;
  created_at: string;
};

/** A person in an event. Answers are keyed by question id; legacy columns are read by answersOf(). */
export type Participant = LegacyColumns & {
  id: string;
  event_id?: string;
  name: string;
  answers?: Answers;
  created_at: string;
  /** Client-only demo profile from src/lib/demo.ts; never stored. */
  demo?: boolean;
};

export type Connection = {
  id: string;
  event_id?: string;
  source: string;
  target: string;
  created_at: string;
};

/** The database's rate-limit and event-full refusals (SQLSTATE MG429) carry a message fit to show people. */
export const limitMessage = (error: { code?: string; message?: string } | null) =>
  error?.code === "MG429" ? (error.message ?? "Too many requests. Wait a few minutes and try again.") : null;
