"use client";

import { useState } from "react";
import { newSecret } from "@/lib/identity";
import { LIMITS, normalizeLink, norm, type Answer, type Answers, type Question } from "@/lib/questions";
import { limitMessage, supabase, type Participant } from "@/lib/supabase";
import { suggestTags } from "@/lib/topics";
import type { KindStyle } from "./kinds";
import LocalDate from "./LocalDate";

export function Chip({
  label,
  active,
  disabled,
  color,
  onClick,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  color?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={onClick ? !!active : undefined}
      className={`rounded-full border px-3 py-1.5 text-sm transition ${
        active
          ? "border-transparent font-medium text-dp-bg"
          : "text-dp-fg hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-35"
      }`}
      style={
        active
          ? { background: color ?? "var(--dp-purple)" }
          : { borderColor: `color-mix(in srgb, ${color ?? "var(--dp-comment)"} 45%, transparent)` }
      }
    >
      {label}
    </button>
  );
}

export function TopicTag({ kind, label }: { kind: KindStyle; label: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs"
      style={{ background: `color-mix(in srgb, ${kind.color} 14%, transparent)` }}
    >
      <span className="font-medium" style={{ color: kind.color }}>{kind.label}</span>
      <span className="text-dp-fg">{label}</span>
    </span>
  );
}

function Q({ n, title, hint, color, children }: { n: number; title: string; hint?: string; color?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-[15px] font-medium text-dp-fg">
        <span className="mr-1.5 font-semibold tabular-nums" style={{ color: color ?? "var(--dp-comment)" }}>
          {n}.
        </span>
        {title}
      </legend>
      {hint && <p className="-mt-1 text-xs text-dp-comment">{hint}</p>}
      {children}
    </fieldset>
  );
}

const has = (list: string[], v: string) => list.some((x) => norm(x) === norm(v));

/** The join form, built from the event's questions. Only the name is required. */
export default function JoinForm({
  slug,
  expiresAt,
  questions,
  kinds,
  onJoined,
}: {
  slug: string;
  expiresAt: string;
  questions: Question[];
  kinds: Record<string, KindStyle>;
  onJoined: (p: Participant, key: string) => void;
}) {
  const [name, setName] = useState("");
  const [answers, setAnswers] = useState<Answers>({});
  /** Suggested topics the person untapped, per text question. */
  const [dropped, setDropped] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const set = (id: string, a: Answer) => setAnswers((prev) => ({ ...prev, [id]: a }));
  const tagsFor = (q: Question) =>
    q.tagger && q.topic ? suggestTags(q.tagger, answers[q.id]?.text ?? "").filter((t) => !has(dropped[q.id] ?? [], t)) : [];
  const badLink = questions.find((q) => q.type === "link" && normalizeLink(answers[q.id]?.text ?? "") === "invalid");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("Tell people what to call you.");
    if (badLink) return setErr(`Check the link for “${badLink.prompt}”: it should be a web address.`);
    // Keep only real answers, tidied: trimmed text, reviewed tags, normalised links.
    const out: Answers = {};
    for (const q of questions) {
      const a = answers[q.id];
      if (q.type === "text" && a?.text?.trim()) out[q.id] = { text: a.text.trim(), ...(q.tagger && q.topic ? { tags: tagsFor(q) } : {}) };
      if (q.type === "link") {
        const url = normalizeLink(a?.text ?? "");
        if (url && url !== "invalid") out[q.id] = { text: url };
      }
      if ((q.type === "one" || q.type === "many") && a?.picks?.length) out[q.id] = { picks: a.picks };
    }
    setBusy(true);
    setErr(null);
    // The key lets this browser remove the profile later; only its hash is stored.
    const key = newSecret();
    const { data, error } = await supabase
      .rpc("join_event", { p_slug: slug, p_name: name.trim().slice(0, 60), p_answers: out, p_key: key })
      .single<Participant>();
    setBusy(false);
    if (error || !data) setErr(limitMessage(error) ?? "Couldn’t add you just now. Check your connection and try again.");
    else onJoined(data, key);
  };

  return (
    <form onSubmit={submit} className="space-y-6 pb-6">
      <div>
        <h2 className="text-2xl font-semibold">
          Join the <span className="text-dp-purple">graph</span>
        </h2>
        <p className="text-sm text-dp-comment">Only your name is required. Every answer gives you more people to meet.</p>
      </div>

      <Q n={1} title="What should people call you?">
        <input className="input" placeholder="e.g. Wei Ling" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="given-name" required />
      </Q>

      {questions.map((q, i) => (
        <Q key={q.id} n={i + 2} color={kinds[q.id]?.color} title={q.prompt} hint={q.type === "many" && q.max ? [q.hint, `${answers[q.id]?.picks?.length ?? 0}/${q.max} picked`].filter(Boolean).join(" · ") : q.hint}>
          {q.type === "text" ? (
            <TextQuestion
              q={q}
              color={kinds[q.id]?.color}
              value={answers[q.id]?.text ?? ""}
              onChange={(text) => set(q.id, { text })}
              suggested={q.tagger && q.topic ? suggestTags(q.tagger, answers[q.id]?.text ?? "") : []}
              dropped={dropped[q.id] ?? []}
              onToggle={(t, on) => setDropped((d) => ({ ...d, [q.id]: on ? [...(d[q.id] ?? []), t] : (d[q.id] ?? []).filter((x) => norm(x) !== norm(t)) }))}
            />
          ) : q.type === "link" ? (
            <>
              <input
                className="input"
                placeholder="linkedin.com/in/yourname"
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                value={answers[q.id]?.text ?? ""}
                onChange={(e) => set(q.id, { text: e.target.value })}
              />
              {badLink?.id === q.id && (answers[q.id]?.text?.length ?? 0) > 8 && <p className="text-xs text-dp-red">That doesn’t look like a web address.</p>}
            </>
          ) : (
            <PickQuestion q={q} color={kinds[q.id]?.color} picks={answers[q.id]?.picks ?? []} onChange={(picks) => set(q.id, { picks })} />
          )}
        </Q>
      ))}

      <p className="text-xs text-dp-comment">
        Everyone with this event’s link can see your answers. You can remove yourself at any time from this phone, and everything is
        deleted on <LocalDate iso={expiresAt} />.
      </p>
      {err && <p className="text-sm text-dp-red">{err}</p>}
      <button
        disabled={busy || !name.trim()}
        className="sticky bottom-3 w-full rounded-lg bg-dp-purple py-3 font-semibold text-dp-bg shadow-lg shadow-dp-bg transition hover:brightness-110 disabled:bg-dp-selection disabled:text-dp-comment"
      >
        {busy ? "Joining…" : "Add me to the graph"}
      </button>
    </form>
  );
}

function TextQuestion({
  q,
  color,
  value,
  onChange,
  suggested,
  dropped,
  onToggle,
}: {
  q: Question;
  color?: string;
  value: string;
  onChange: (v: string) => void;
  suggested: string[];
  dropped: string[];
  onToggle: (tag: string, drop: boolean) => void;
}) {
  return (
    <>
      <input className="input" value={value} maxLength={LIMITS.text} onChange={(e) => onChange(e.target.value)} />
      {suggested.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs text-dp-comment">Topics we’ll link you by. Tap any you don’t want.</p>
          <div className="flex flex-wrap gap-2">
            {suggested.map((t) => {
              const on = !has(dropped, t);
              return <Chip key={t} label={on ? `${q.label}: ${t}` : t} active={on} color={color} onClick={() => onToggle(t, on)} />;
            })}
          </div>
        </div>
      )}
    </>
  );
}

function PickQuestion({ q, color, picks, onChange }: { q: Question; color?: string; picks: string[]; onChange: (p: string[]) => void }) {
  const [custom, setCustom] = useState("");
  const max = q.type === "one" ? 1 : (q.max ?? 3);
  const full = q.type === "many" && picks.length >= max;
  const own = picks.filter((p) => !has(q.options ?? [], p));

  const toggle = (o: string) => {
    if (has(picks, o)) return onChange(picks.filter((x) => norm(x) !== norm(o)));
    if (q.type === "one") return onChange([o]);
    if (!full) onChange([...picks, o]);
  };
  const add = () => {
    const v = custom.trim().slice(0, LIMITS.option);
    if (v && !has(picks, v) && !full) onChange(q.type === "one" ? [v] : [...picks, v]);
    setCustom("");
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {[...(q.options ?? []), ...own].map((o) => {
          const on = has(picks, o);
          return <Chip key={o} label={o} active={on} disabled={!on && full} color={color} onClick={() => toggle(o)} />;
        })}
      </div>
      {q.other && (
        <div className="flex gap-2">
          <input
            className="input"
            placeholder={full ? `${max} picked. Untap one to add your own` : q.options?.length ? "Something else? Type it here" : "Type your answer"}
            value={custom}
            disabled={full}
            maxLength={LIMITS.option}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" onClick={add} disabled={full || !custom.trim()} className="rounded-lg border border-dp-comment/40 px-4 text-sm hover:border-dp-purple disabled:opacity-35">
            Add
          </button>
        </div>
      )}
    </>
  );
}
