"use client";

import { useState } from "react";
import { suggestQuestions, type Suggested } from "@/lib/ai";
import { blankQuestion, cleanQuestions, TYPE_NAME, type Question } from "@/lib/questions";

/** "Suggest with AI" inside the question editor: describe the event, get drafts, add the ones you like. */
export default function AiQuestions({
  slug,
  adminKey,
  eventName,
  draft,
  full,
  onAdd,
}: {
  slug: string;
  adminKey: string;
  eventName: string;
  draft: Question[];
  full: boolean;
  onAdd: (q: Question) => void;
}) {
  const [about, setAbout] = useState(eventName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<Suggested[] | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    const r = await suggestQuestions(slug, adminKey, about, draft);
    setBusy(false);
    if (r.error !== null) return setError(r.error);
    setIdeas(r.data);
    if (!r.data.length) setError("No suggestions this time. Try describing who’s coming and why.");
  };

  const add = (s: Suggested, i: number) => {
    // A fresh id, then the same clean-up a manual edit gets.
    const [q] = cleanQuestions([{ ...s, id: blankQuestion(s.type).id }]);
    onAdd(q);
    setIdeas((list) => list?.filter((_, j) => j !== i) ?? null);
  };

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-dp-pink/50 bg-dp-bg/40 p-4">
      <div>
        <p className="text-sm font-medium">
          <span className="text-dp-pink">✦</span> Suggest questions with AI
        </p>
        <p className="text-xs text-dp-comment">Describe your event and who’s coming. Free models, 10 tries a day. Nothing is added until you pick it.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className="input flex-1"
          value={about}
          maxLength={300}
          onChange={(e) => setAbout(e.target.value)}
          placeholder="e.g. Fintech meetup for founders and investors"
          aria-label="Describe your event"
        />
        <button
          disabled={busy || about.trim().length < 3}
          onClick={run}
          className="h-11 shrink-0 rounded-lg bg-dp-pink px-4 font-semibold text-dp-bg disabled:opacity-50"
        >
          {busy ? "Thinking…" : ideas ? "Suggest again" : "Suggest"}
        </button>
      </div>
      {error && (
        <p role="status" className="text-sm text-dp-orange">
          {error}
        </p>
      )}
      {!!ideas?.length && (
        <ul className="space-y-2">
          {ideas.map((s, i) => (
            <li key={`${s.prompt}-${i}`} className="flex items-start gap-3 rounded-lg bg-dp-selection/50 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.prompt}</p>
                <p className="text-xs text-dp-comment">
                  {TYPE_NAME[s.type]} · {s.label}
                  {s.options?.length ? ` · ${s.options.slice(0, 6).join(", ")}${s.options.length > 6 ? "…" : ""}` : ""}
                </p>
              </div>
              <button
                disabled={full}
                onClick={() => add(s, i)}
                className="h-9 shrink-0 rounded-lg border border-dp-pink/50 px-3 text-sm text-dp-pink hover:bg-dp-pink/10 disabled:opacity-40"
              >
                + Add
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
