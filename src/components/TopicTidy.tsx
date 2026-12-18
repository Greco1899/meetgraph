"use client";

import { useEffect, useMemo, useState } from "react";
import { suggestMerges, type Merge } from "@/lib/ai";
import { questionsOf, type Question } from "@/lib/questions";
import { limitMessage, supabase, type EventInfo, type Participant } from "@/lib/supabase";
import { participantTopics, topicKey, type TopicAliases } from "@/lib/topics";
import { VARS } from "./colors";
import { kindStyles } from "./kinds";
import Panel from "./Panel";

/**
 * Merge topics that mean the same thing ("SWE", "Software Eng" → "Engineer") so those people link up.
 * AI proposes, the organiser ticks what to keep, and merges are stored as events.topic_aliases.
 * Only topic labels go to the AI, never names or links.
 */
export default function TopicTidy({ event, adminKey }: { event: EventInfo; adminKey: string }) {
  const [data, setData] = useState<{ questions: Question[]; aliases: TopicAliases; people: Participant[] } | null>(null);
  const [ideas, setIdeas] = useState<(Merge & { on: boolean })[] | null>(null);
  const [busy, setBusy] = useState<"ai" | "save" | null>(null);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("events").select("questions, topic_aliases").eq("id", event.id).single<{ questions: Question[] | null; topic_aliases: TopicAliases | null }>(),
      supabase.from("participants").select("*").eq("event_id", event.id),
    ]).then(([e, p]) => {
      if (!active || !e.data) return;
      setData({ questions: questionsOf(e.data), aliases: e.data.topic_aliases ?? {}, people: p.data ?? [] });
    });
    return () => {
      active = false;
    };
  }, [event.id]);

  // Each topic question's labels as people see them now (merges applied), and which raw answers sit behind each.
  const kinds = useMemo(() => {
    if (!data) return [];
    const byKind = new Map<string, Map<string, { label: string; raw: Set<string> }>>();
    for (const p of data.people) {
      const raw = participantTopics(p, data.questions);
      for (const t of raw) {
        const label = data.aliases[t.key] ?? t.label;
        const shown = topicKey(t.kind, label);
        const kind = byKind.get(t.kind) ?? new Map();
        const entry = kind.get(shown) ?? { label, raw: new Set<string>() };
        entry.raw.add(t.key);
        kind.set(shown, entry);
        byKind.set(t.kind, kind);
      }
    }
    return data.questions
      .filter((q) => q.topic && byKind.has(q.id))
      .map((q) => ({ id: q.id, label: q.label, entries: byKind.get(q.id)! }));
  }, [data]);

  if (!data) return null;
  const style = kindStyles(data.questions, VARS);
  const labelOf = (id: string) => data.questions.find((q) => q.id === id)?.label ?? id;
  const enough = kinds.some((k) => k.entries.size >= 2);
  const merged = Object.entries(data.aliases);

  const ask = async () => {
    setBusy("ai");
    setStatus(null);
    const r = await suggestMerges(
      event.slug,
      adminKey,
      kinds.map((k) => ({ id: k.id, label: k.label, labels: [...k.entries.values()].map((e) => e.label) })),
    );
    setBusy(null);
    if (r.error !== null) return setStatus({ text: r.error, ok: false });
    setIdeas(r.data.map((m) => ({ ...m, on: true })));
    if (!r.data.length) setStatus({ text: "Nothing to merge: your topics already look tidy.", ok: true });
  };

  const save = async (aliases: TopicAliases) => {
    setBusy("save");
    setStatus(null);
    const payload = Object.keys(aliases).length ? aliases : null;
    const { data: ok, error } = await supabase.rpc("admin_set_topic_aliases", { p_slug: event.slug, p_key: adminKey, p_aliases: payload });
    setBusy(null);
    if (error || !ok) return setStatus({ text: limitMessage(error) ?? "Couldn’t save. Check your connection and try again.", ok: false });
    setData({ ...data, aliases });
    setIdeas(null);
    setStatus({ text: "Saved. The live graph updates straight away.", ok: true });
  };

  const accept = () => {
    const next = { ...data.aliases };
    for (const m of ideas ?? []) {
      if (!m.on) continue;
      const entries = kinds.find((k) => k.id === m.kind)?.entries;
      for (const from of m.from) {
        // Point every raw answer behind this label at the new one.
        for (const raw of entries?.get(topicKey(m.kind, from))?.raw ?? []) {
          if (raw === topicKey(m.kind, m.to)) delete next[raw];
          else next[raw] = m.to;
        }
      }
    }
    save(next);
  };

  const unmerge = (key: string) => {
    const next = { ...data.aliases };
    delete next[key];
    save(next);
  };

  return (
    <Panel accent="yellow" shape="pentagon" title="Tidy topics" count={merged.length || null}>
      <p className="max-w-2xl text-sm text-dp-comment">
        People type the same thing different ways. Merge duplicates so they link up on the graph. Only the topic words go to the AI
        (free models, 10 tries a day), never names.
      </p>

      {merged.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {merged.map(([key, to]) => {
            const kind = key.slice(0, key.indexOf(":"));
            return (
              <li key={key} className="flex items-center gap-1 rounded-full bg-dp-selection/60 py-1 pr-1 pl-3 text-sm">
                <span style={{ color: style[kind]?.color }}>{labelOf(kind)}:</span>
                <span className="text-dp-comment">{key.slice(kind.length + 1)}</span> → {to}
                <button
                  aria-label={`Undo merge of ${key.slice(kind.length + 1)}`}
                  disabled={!!busy}
                  onClick={() => unmerge(key)}
                  className="grid size-7 place-items-center rounded-full text-dp-comment hover:bg-dp-selection hover:text-dp-fg"
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {ideas && ideas.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Suggested merges: untick any you don’t want.</p>
          <ul className="space-y-2">
            {ideas.map((m, i) => (
              <li key={i}>
                <label className="flex items-start gap-3 rounded-lg bg-dp-selection/50 px-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={m.on}
                    onChange={(e) => setIdeas((list) => list!.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))}
                    className="mt-0.5 size-4 accent-[var(--dp-yellow)]"
                  />
                  <span>
                    <span style={{ color: style[m.kind]?.color }}>{labelOf(m.kind)}:</span> {m.from.join(", ")} →{" "}
                    <strong>{m.to}</strong>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {ideas?.length ? (
          <>
            <button
              disabled={!!busy || !ideas.some((m) => m.on)}
              onClick={accept}
              className="h-11 rounded-lg bg-dp-yellow px-5 font-semibold text-dp-bg disabled:opacity-50"
            >
              {busy === "save" ? "Saving…" : "Merge ticked"}
            </button>
            <button onClick={() => setIdeas(null)} className="h-11 px-2 text-sm text-dp-comment underline underline-offset-2">
              Dismiss
            </button>
          </>
        ) : (
          <button
            disabled={!!busy || !enough}
            onClick={ask}
            className="h-11 rounded-lg bg-dp-yellow px-5 font-semibold text-dp-bg disabled:opacity-50"
          >
            {busy === "ai" ? "Looking…" : "✦ Find duplicates with AI"}
          </button>
        )}
        {!enough && !ideas && <p className="text-sm text-dp-comment">Once a few people have joined, there’ll be something to tidy.</p>}
      </div>
      {status && (
        <p role="status" className={`text-sm ${status.ok ? "text-dp-green" : "text-dp-orange"}`}>
          {status.text}
        </p>
      )}
    </Panel>
  );
}
