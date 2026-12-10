import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);

export type Participant = {
  id: string;
  name: string;
  role: string | null;
  interests: string[];
  looking_for: string | null;
  keyboard: "must-have" | "meh" | null;
  agents: string[];
  into_topics: string[];
  works_as: string[];
  working_on: string | null;
  working_on_topics: string[];
  linkedin: string | null;
  country?: string | null;
  created_at: string;
  /** Client-only demo profile from src/lib/demo.ts; never stored. */
  demo?: boolean;
};

export type Connection = {
  id: string;
  source: string;
  target: string;
  created_at: string;
};
