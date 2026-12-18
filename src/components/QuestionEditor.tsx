"use client";

import { useEffect, useState } from "react";
import {
  blankQuestion,
  cleanQuestions,
  LIMITS,
  problemWith,
  QUESTION_LIBRARY,
  questionsOf,
  STARTER_QUESTIONS,
  TYPE_NAME,
  type Question,
  type QuestionType,
} from "@/lib/questions";
import { limitMessage, supabase, type EventInfo } from "@/lib/supabase";
import AiQuestions from "./AiQuestions";
import { VARS } from "./colors";
import { kindStyles } from "./kinds";
import Panel from "./Panel";
import { svgPath } from "./shapes";

const same = (a: Question[], b: Question[]) => JSON.stringify(cleanQuestions(a)) === JSON.stringify(cleanQuestions(b));

/**
 * The organiser's question list. Starts from the starter set; saving stores the event's own copy.
 * A question's type is fixed once added, so earlier answers always still fit it.
 */
export default function QuestionEditor({ event, adminKey }: { event: EventInfo; adminKey: string }) {
  const [saved, setSaved] = useState<{ questions: Question[]; custom: boolean } | null>(null);
  const [draft, setDraft] = useState<Question[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Read the current list fresh: the page's copy of the event may be a few minutes old.
  useEffect(() => {
    let active = true;
    supabase
      .from("events")
      .select("questions")
      .eq("id", event.id)
      .single<{ questions: Question[] | null }>()
      .then(({ data }) => {
        if (!active || !data) return;
        setSaved({ questions: questionsOf(data), custom: data.questions !== null });
        setDraft(questionsOf(data));
      });
    return () => {
      active = false;
    };
  }, [event.id]);

  if (!saved) return <p className="text-dp-comment">Loading questions…</p>;
  // Same colour and shape per topic question as the graph and its legend.
  const kinds = kindStyles(draft, VARS);

  const dirty = !same(draft, saved.questions);
  const problem = problemWith(draft);

  const update = (id: string, change: Partial<Question>) => setDraft((qs) => qs.map((q) => (q.id === id ? { ...q, ...change } : q)));
  const move = (i: number, by: number) =>
    setDraft((qs) => {
      const next = [...qs];
      const [q] = next.splice(i, 1);
      next.splice(i + by, 0, q);
      return next;
    });
  const add = (q: Question) => {
    setDraft((qs) => [...qs, q]);
    setOpen(q.id);
    setStatus(null);
  };

  const save = async (questions: Question[] | null) => {
    setBusy(true);
    setStatus(null);
    const payload = questions && cleanQuestions(questions);
    const { data, error } = await supabase.rpc("admin_set_questions", { p_slug: event.slug, p_key: adminKey, p_questions: payload });
    setBusy(false);
    if (error || !data) return setStatus({ text: limitMessage(error) ?? "Couldn’t save. Check your connection and try again.", ok: false });
    const now = payload ?? STARTER_QUESTIONS;
    setSaved({ questions: now, custom: payload !== null });
    setDraft(now);
    setConfirmReset(false);
    setStatus({ text: "Saved. Open join forms update straight away.", ok: true });
  };

  const full = draft.length >= LIMITS.questions;

  return (
    <Panel accent="green" shape="triangle" title="Questions">
      <div>
        <p className="mt-1 max-w-2xl text-sm text-dp-comment">
          {saved.custom ? "Your own set." : "You’re on the starter set, which works for most events."} Everyone is asked their name
          first. Picked answers become topics on the graph, which is how people find each other.
        </p>
      </div>

      <ol className="space-y-2">
        <li className="rounded-xl border border-dp-selection/70 bg-dp-bg/60 px-4 py-3 text-dp-comment">
          <span className="mr-2">1.</span>What should people call you? <span className="text-xs">(always asked)</span>
        </li>
        {draft.map((q, i) => (
          <li
            key={q.id}
            className="rounded-xl border bg-dp-bg/60"
            style={{ borderColor: `color-mix(in srgb, ${kinds[q.id]?.color ?? "var(--dp-selection)"} 45%, transparent)` }}
          >
            <div className="flex items-center gap-2 px-4 py-3">
              <button onClick={() => setOpen(open === q.id ? null : q.id)} className="min-w-0 flex-1 text-left" aria-expanded={open === q.id}>
                <p className="truncate">
                  <span className="mr-2 font-semibold tabular-nums" style={{ color: kinds[q.id]?.color ?? "var(--dp-comment)" }}>
                    {i + 2}.
                  </span>
                  {q.prompt || <span className="italic text-dp-comment">New question</span>}
                </p>
                <p className="text-xs text-dp-comment">
                  {TYPE_NAME[q.type]}
                  {q.label && ` · ${q.label}`}
                  {q.topic && kinds[q.id] && (
                    <span style={{ color: kinds[q.id].color }}>
                      {" · "}
                      <svg viewBox="0 0 16 16" className="mb-px inline size-3" aria-hidden>
                        <path d={svgPath(kinds[q.id].shape, 8, 8, 5.5)} fill="currentColor" />
                      </svg>{" "}
                      on the graph
                    </span>
                  )}
                </p>
              </button>
              <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</IconButton>
              <IconButton label="Move down" disabled={i === draft.length - 1} onClick={() => move(i, 1)}>↓</IconButton>
              <IconButton label={`Remove question ${i + 2}`} onClick={() => setDraft((qs) => qs.filter((x) => x.id !== q.id))}>✕</IconButton>
            </div>
            {open === q.id && <Fields q={q} onChange={(c) => update(q.id, c)} />}
          </li>
        ))}
      </ol>

      <AiQuestions slug={event.slug} adminKey={adminKey} eventName={event.name} draft={draft} full={full} onAdd={add} />

      <div className="space-y-3 rounded-xl border border-dashed border-dp-green/50 bg-dp-bg/40 p-4">
        <p className="text-sm font-medium">Add a question {full && <span className="font-normal text-dp-comment">(limit of {LIMITS.questions} reached)</span>}</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(TYPE_NAME) as QuestionType[]).map((t) => (
            <button key={t} disabled={full} onClick={() => add(blankQuestion(t))} className="h-10 rounded-lg border border-dp-green/40 px-3 text-sm text-dp-green hover:bg-dp-green/10 disabled:opacity-40">
              + {TYPE_NAME[t]}
            </button>
          ))}
        </div>
        <p className="pt-1 text-sm text-dp-comment">Or pick a ready-made one:</p>
        <div className="flex flex-wrap gap-2">
          {[...STARTER_QUESTIONS, ...QUESTION_LIBRARY]
            .filter((lib) => !draft.some((q) => q.id === lib.id))
            .map((lib) => (
              <button key={lib.id} disabled={full} onClick={() => add(structuredClone(lib))} className="h-10 rounded-lg bg-dp-selection/70 px-3 text-sm hover:ring-2 hover:ring-dp-green disabled:opacity-40">
                + {lib.prompt}
              </button>
            ))}
        </div>
      </div>

      <p className="text-xs text-dp-comment">
        People who already joined keep their answers. Rewording is safe; a renamed choice starts a new topic, and a removed question hides its answers.
      </p>

      <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center gap-3 border-t border-dp-selection bg-dp-bg px-5 py-3 md:static md:mx-0 md:border-0 md:p-0">
        <button
          disabled={!dirty || !!problem || busy}
          onClick={() => save(draft)}
          className="h-11 rounded-lg bg-dp-purple px-5 font-semibold text-dp-bg disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save questions"}
        </button>
        {dirty && (
          <button onClick={() => setDraft(saved.questions)} className="h-11 px-2 text-sm text-dp-comment underline underline-offset-2">
            Discard changes
          </button>
        )}
        {saved.custom &&
          (confirmReset ? (
            <span className="flex items-center gap-2 text-sm">
              Go back to the starter set?
              <button disabled={busy} onClick={() => save(null)} className="h-10 rounded-lg bg-dp-red px-3 font-semibold text-dp-bg">Reset</button>
              <button onClick={() => setConfirmReset(false)} className="h-10 px-2 text-dp-comment">Cancel</button>
            </span>
          ) : (
            <button onClick={() => setConfirmReset(true)} className="h-11 px-2 text-sm text-dp-comment underline underline-offset-2">
              Reset to starter set
            </button>
          ))}
        <p role="status" className={`w-full text-sm ${problem && dirty ? "text-dp-orange" : status?.ok ? "text-dp-green" : "text-dp-red"}`}>
          {dirty && problem ? problem : status?.text}
        </p>
      </div>
    </Panel>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-10 shrink-0 place-items-center rounded-lg text-dp-comment hover:bg-dp-selection hover:text-dp-fg disabled:opacity-30">
      {children}
    </button>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="block text-xs text-dp-comment">{hint}</span>}
      {children}
    </label>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-[var(--dp-purple)]" />
      <span>{children}</span>
    </label>
  );
}

function Fields({ q, onChange }: { q: Question; onChange: (c: Partial<Question>) => void }) {
  const pick = q.type === "one" || q.type === "many";
  return (
    <div className="space-y-4 border-t border-dp-selection px-4 py-4">
      <Field label="Question">
        <input className="input" value={q.prompt} maxLength={LIMITS.prompt} onChange={(e) => onChange({ prompt: e.target.value })} placeholder="e.g. What brings you here?" />
      </Field>
      <Field label="Help text (optional)">
        <input className="input" value={q.hint ?? ""} maxLength={LIMITS.hint} onChange={(e) => onChange({ hint: e.target.value })} />
      </Field>
      <Field label="Short label" hint="Shown on profiles and the graph legend, e.g. “From” or “Into”.">
        <input className="input" value={q.label} maxLength={LIMITS.label} onChange={(e) => onChange({ label: e.target.value })} />
      </Field>

      {pick && (
        <>
          <Field label="Choices" hint="One per line.">
            <textarea
              className="input min-h-32 py-2"
              value={(q.options ?? []).join("\n")}
              onChange={(e) => onChange({ options: e.target.value.split("\n").slice(0, LIMITS.options) })}
            />
          </Field>
          {q.type === "many" && (
            <Field label="How many can people pick?">
              <input
                type="number"
                min={1}
                max={LIMITS.max}
                className="input w-24"
                value={q.max ?? 3}
                onChange={(e) => onChange({ max: Number(e.target.value) || 1 })}
              />
            </Field>
          )}
          <Check checked={!!q.other} onChange={(other) => onChange({ other })}>
            Let people type their own answer
          </Check>
          <Check checked={!!q.topic} onChange={(topic) => onChange({ topic })}>
            Link people by their answers on the graph
          </Check>
        </>
      )}

      {q.type === "text" && (
        <Field label="Link people on the graph?" hint="We suggest topics from the words people type; they can untap any before joining.">
          <select
            className="input"
            value={q.topic && q.tagger ? q.tagger : ""}
            onChange={(e) => {
              const tagger = e.target.value as Question["tagger"] | "";
              onChange(tagger ? { topic: true, tagger } : { topic: false, tagger: undefined });
            }}
          >
            <option value="">No, just show the answer on their profile</option>
            <option value="roles">Yes, by job role (Designer, Engineer, Founder…)</option>
            <option value="projects">Yes, by theme (AI, Health, Games, Climate…)</option>
          </select>
        </Field>
      )}

      {q.type === "link" && <p className="text-sm text-dp-comment">Shown as a link on their profile. Only https web addresses are accepted.</p>}
    </div>
  );
}
