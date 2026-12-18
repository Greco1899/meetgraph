// The organiser's AI helper: calls the ai-assist Edge Function (supabase/functions/ai-assist), which holds the
// OpenRouter key, checks the admin key and enforces the daily quotas. Suggestions are never saved by it.
import { FunctionsHttpError } from "@supabase/supabase-js";
import type { Question } from "./questions";
import { supabase } from "./supabase";

export type Suggested = Omit<Question, "id">;
export type Merge = { kind: string; from: string[]; to: string };

type Result<T> = { data: T; error: null } | { data: null; error: string };

async function call<T>(body: Record<string, unknown>): Promise<Result<T>> {
  const { data, error } = await supabase.functions.invoke("ai-assist", { body });
  if (!error) return { data: data as T, error: null };
  if (error instanceof FunctionsHttpError) {
    const msg = await error.context.json().then((b: { error?: string }) => b.error).catch(() => null);
    if (msg) return { data: null, error: msg };
  }
  return { data: null, error: "Couldn’t reach the AI helper. Check your connection and try again." };
}

export async function suggestQuestions(slug: string, key: string, about: string, existing: Question[]): Promise<Result<Suggested[]>> {
  const r = await call<{ questions: Suggested[] }>({ action: "questions", slug, key, about, existing: existing.map((q) => q.prompt) });
  return r.error !== null ? r : { data: r.data.questions ?? [], error: null };
}

export async function suggestMerges(
  slug: string,
  key: string,
  kinds: { id: string; label: string; labels: string[] }[],
): Promise<Result<Merge[]>> {
  const r = await call<{ merges: Merge[] }>({ action: "topics", slug, key, kinds });
  return r.error !== null ? r : { data: r.data.merges ?? [], error: null };
}
