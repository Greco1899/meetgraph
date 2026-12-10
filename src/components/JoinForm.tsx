"use client";

import { useMemo, useState } from "react";
import { supabase, type Participant } from "@/lib/supabase";
import {
  AGENTS,
  AGENTS_NOT_YET,
  COUNTRY_OPTIONS,
  MAX_COUNTRY_CHARS,
  INTO_OPTIONS,
  KIND_LABEL,
  MAX_BUILDING_CHARS,
  MAX_INTO,
  MAX_ROLE_WORDS,
  matchRoles,
  norm,
  normalizeLinkedIn,
  suggestBuildingTopics,
  type TopicKind,
} from "@/lib/topics";
import { KIND_COLOR } from "./colors";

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
          : "border-dp-comment/40 text-dp-fg hover:border-dp-purple disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-dp-comment/40"
      }`}
      style={active ? { background: color ?? "var(--color-dp-purple)" } : undefined}
    >
      {label}
    </button>
  );
}

export function TopicTag({ kind, label }: { kind: TopicKind; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-dp-selection px-2.5 py-1 text-xs">
      <span style={{ color: KIND_COLOR[kind] }}>{KIND_LABEL[kind]}</span>
      <span className="text-dp-fg">{label}</span>
    </span>
  );
}

function Q({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-[15px] font-medium text-dp-fg">
        <span className="mr-1.5 text-dp-comment">{n}.</span>
        {title}
      </legend>
      {hint && <p className="-mt-1 text-xs text-dp-comment">{hint}</p>}
      {children}
    </fieldset>
  );
}

const has = (list: string[], v: string) => list.some((x) => norm(x) === norm(v));

export default function JoinForm({ onJoined }: { onJoined: (p: Participant) => void }) {
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [keyboard, setKeyboard] = useState<"must-have" | "meh" | null>(null);
  const [agents, setAgents] = useState<string[]>([]);
  const [into, setInto] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [role, setRole] = useState("");
  const [building, setBuilding] = useState("");
  const [dropped, setDropped] = useState<string[]>([]);
  const [linkedin, setLinkedin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const worksAs = useMemo(() => matchRoles(role), [role]);
  const suggested = useMemo(() => suggestBuildingTopics(building), [building]);
  const buildingTopics = suggested.filter((t) => !has(dropped, t));
  const roleWords = role.trim() ? role.trim().split(/\s+/).length : 0;
  const intoFull = into.length >= MAX_INTO;
  const linkedinValue = normalizeLinkedIn(linkedin);

  const toggleAgent = (a: string) =>
    setAgents((prev) => {
      if (has(prev, a)) return prev.filter((x) => x !== a);
      // "Not yet" answers are exclusive: picking one clears everything else, and vice versa.
      if (AGENTS_NOT_YET.includes(a)) return [a];
      return [...prev.filter((x) => !AGENTS_NOT_YET.includes(x)), a];
    });

  const toggleInto = (i: string) =>
    setInto((prev) => (has(prev, i) ? prev.filter((x) => norm(x) !== norm(i)) : prev.length >= MAX_INTO ? prev : [...prev, i]));

  const addCustom = () => {
    const v = custom.trim().slice(0, 24);
    if (v && !has(into, v) && !intoFull) setInto((p) => [...p, v]);
    setCustom("");
  };

  const onRole = (v: string) => {
    const words = v.trim().split(/\s+/).filter(Boolean);
    if (words.length > MAX_ROLE_WORDS) return;
    setRole(v);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("Tell people what to call you.");
    if (linkedinValue === "invalid") return setErr("That LinkedIn link should look like linkedin.com/in/yourname.");
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase
      .from("participants")
      .insert({
        name: name.trim().slice(0, 60),
        keyboard,
        agents,
        into_topics: into,
        role: role.trim() || null,
        works_as: worksAs,
        working_on: building.trim() || null,
        working_on_topics: buildingTopics,
        linkedin: linkedinValue,
        country: country.trim() || null,
      })
      .select()
      .single();
    setBusy(false);
    if (error || !data) setErr(error?.message ?? "Something went wrong. Try again.");
    else onJoined(data);
  };

  const customInto = into.filter((i) => !has(INTO_OPTIONS, i));

  return (
    <form onSubmit={submit} className="space-y-6 pb-6">
      <div>
        <h2 className="text-xl font-semibold text-dp-purple">Join the graph</h2>
        <p className="text-sm text-dp-comment">Only your name is required. Every tap gives you more people to meet.</p>
      </div>

      <Q n={1} title="What should people call you?">
        <input className="input" placeholder="e.g. Wei Ling" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="given-name" required />
      </Q>

      <Q n={2} title="What do you do?" hint={`${roleWords}/${MAX_ROLE_WORDS} words`}>
        <input className="input" placeholder="e.g. Designer at a fintech" value={role} onChange={(e) => onRole(e.target.value)} maxLength={60} />
        {worksAs.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {worksAs.map((w) => (
              <TopicTag key={w} kind="works" label={w} />
            ))}
          </div>
        )}
      </Q>

      <Q n={3} title="Which country are you from?">
        <div className="flex flex-wrap gap-2">
          {COUNTRY_OPTIONS.map(([flag, c]) => {
            const on = norm(country) === norm(c);
            return <Chip key={c} label={`${flag} ${c}`} active={on} color={KIND_COLOR.from} onClick={() => setCountry(on ? "" : c)} />;
          })}
        </div>
        <input
          className="input"
          placeholder="Somewhere else? Type it here"
          maxLength={MAX_COUNTRY_CHARS}
          autoComplete="country-name"
          value={COUNTRY_OPTIONS.some(([, c]) => norm(c) === norm(country)) ? "" : country}
          onChange={(e) => setCountry(e.target.value)}
        />
      </Q>

      <Q n={4} title="Mechanical keyboard: must-have or meh?">
        <div className="flex gap-2">
          <Chip label="Must-have ⌨️" active={keyboard === "must-have"} onClick={() => setKeyboard(keyboard === "must-have" ? null : "must-have")} />
          <Chip label="Meh" active={keyboard === "meh"} onClick={() => setKeyboard(keyboard === "meh" ? null : "meh")} />
        </div>
      </Q>

      <Q n={5} title="Which AI agents do you use?" hint="Tap all that apply.">
        <div className="flex flex-wrap gap-2">
          {[...AGENTS, ...AGENTS_NOT_YET].map((a) => (
            <Chip key={a} label={a} active={agents.includes(a)} color={KIND_COLOR.uses} onClick={() => toggleAgent(a)} />
          ))}
        </div>
      </Q>

      <Q n={6} title="Pick up to 3 things you're into outside tech." hint={`${into.length}/${MAX_INTO} picked`}>
        <div className="flex flex-wrap gap-2">
          {[...INTO_OPTIONS, ...customInto].map((i) => {
            const on = has(into, i);
            return <Chip key={i} label={i} active={on} disabled={!on && intoFull} color={KIND_COLOR.into} onClick={() => toggleInto(i)} />;
          })}
        </div>
        <div className="flex gap-2">
          <input
            className="input"
            placeholder={intoFull ? "3 picked. Untap one to add your own" : "Add your own…"}
            value={custom}
            disabled={intoFull}
            maxLength={24}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
          />
          <button type="button" onClick={addCustom} disabled={intoFull || !custom.trim()} className="rounded-lg border border-dp-comment/40 px-4 text-sm hover:border-dp-purple disabled:opacity-35">
            Add
          </button>
        </div>
      </Q>

      <Q n={7} title="What are you building or tinkering with right now?">
        <input
          className="input"
          placeholder="e.g. a plant sensor for my HDB corridor"
          value={building}
          maxLength={MAX_BUILDING_CHARS}
          onChange={(e) => setBuilding(e.target.value)}
        />
        {suggested.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs text-dp-comment">Suggested topics. Tap any you don’t want before saving.</p>
            <div className="flex flex-wrap gap-2">
              {suggested.map((t) => {
                const on = !has(dropped, t);
                return (
                  <Chip
                    key={t}
                    label={on ? `Working on: ${t}` : t}
                    active={on}
                    color={KIND_COLOR.building}
                    onClick={() => setDropped((d) => (on ? [...d, t] : d.filter((x) => norm(x) !== norm(t))))}
                  />
                );
              })}
            </div>
          </div>
        )}
      </Q>

      <Q n={8} title="LinkedIn profile (optional)" hint="So people you missed can find you after the event. Only shown when someone opens your profile.">
        <input
          className="input"
          placeholder="linkedin.com/in/yourname"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          value={linkedin}
          onChange={(e) => setLinkedin(e.target.value)}
        />
        {linkedinValue === "invalid" && linkedin.length > 8 && <p className="text-xs text-dp-red">Use the format linkedin.com/in/yourname</p>}
      </Q>

      {err && <p className="text-sm text-dp-red">{err}</p>}
      <button
        disabled={busy || !name.trim()}
        className="sticky bottom-3 w-full rounded-lg bg-dp-purple py-3 font-semibold text-dp-bg shadow-lg shadow-dp-bg transition hover:brightness-110 disabled:opacity-50"
      >
        {busy ? "Joining…" : "Add me to the graph"}
      </button>
    </form>
  );
}
