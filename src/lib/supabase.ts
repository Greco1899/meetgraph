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
  created_at: string;
};

export type Connection = {
  id: string;
  source: string;
  target: string;
  created_at: string;
};
