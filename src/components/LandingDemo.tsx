"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { demoPeople, DEMO_CONNECTIONS } from "@/lib/demo";
import { answersOf, STARTER_QUESTIONS, type Question } from "@/lib/questions";
import type { Participant } from "@/lib/supabase";
import { participantTopics, topicNodeId, type Topic } from "@/lib/topics";
import { mix, usePalette, VARS } from "./colors";
import { kindStyles } from "./kinds";
import Logo from "./Logo";
import { svgPath } from "./shapes";
import ThemeToggle from "./ThemeToggle";

// Graph touches window, so it only ever loads in the browser.
const Graph = dynamic(() => import("./Graph"), { ssr: false });

// The front-page demo: the real graph, the starter questions and the made-up demo people, all in the browser.
// A visitor can add themselves and watch their links form. Nothing here is ever sent to Supabase.
const QUESTIONS = STARTER_QUESTIONS;
// CSS-variable colours for HTML; the graph canvas gets hexes for the current theme.
const KINDS = kindStyles(QUESTIONS, VARS);
// Drawn as ordinary people here: the whole hero is labelled as a demo, so the dashed "not real" styling would only add noise.
const PEOPLE: Participant[] = demoPeople(QUESTIONS).map((p) => ({ ...p, demo: false }));
const YOU = "you";
// Offer only what someone in the demo room already picked, most popular first, so every pick makes a link.
const PICK_QUESTIONS: Question[] = ["into", "here_for"].flatMap((id) => {
  const q = QUESTIONS.find((x) => x.id === id);
  if (!q?.options) return [];
  const count = new Map<string, number>();
  for (const p of PEOPLE) for (const o of answersOf(p)[id]?.picks ?? []) count.set(o, (count.get(o) ?? 0) + 1);
  return [{ ...q, options: q.options.filter((o) => count.has(o)).sort((a, b) => count.get(b)! - count.get(a)!) }];
});

type Mode = "intro" | "join" | "joined";

export default function LandingDemo() {
  const [mode, setMode] = useState<Mode>("intro");
  const [name, setName] = useState("");
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  const [visitor, setVisitor] = useState<Participant | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const graphBox = useRef<HTMLDivElement>(null);
  const palette = usePalette();
  const graphKinds = useMemo(() => kindStyles(QUESTIONS, palette), [palette]);

  const people = useMemo(() => (visitor ? [...PEOPLE, visitor] : PEOPLE), [visitor]);
  const topicsById = useMemo(() => new Map(people.map((p) => [p.id, participantTopics(p, QUESTIONS)])), [people]);

  // Who the visitor shares the most with, best first.
  const matches = useMemo(() => {
    if (!visitor) return [];
    const mine = new Set((topicsById.get(YOU) ?? []).map((t) => t.key));
    return PEOPLE.map((p) => ({ person: p, shared: (topicsById.get(p.id) ?? []).filter((t) => mine.has(t.key)) }))
      .filter((m) => m.shared.length)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, 3);
  }, [visitor, topicsById]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSelectedId(null);
      setMode((m) => (m === "join" ? "intro" : m));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = (q: Question, option: string) =>
    setPicks((all) => {
      const cur = all[q.id] ?? [];
      const next = cur.includes(option) ? cur.filter((o) => o !== option) : cur.length < (q.max ?? 1) ? [...cur, option] : cur;
      return { ...all, [q.id]: next };
    });

  const canJoin = name.trim() && PICK_QUESTIONS.some((q) => picks[q.id]?.length);

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canJoin) return;
    setVisitor({
      id: YOU,
      name: name.trim(),
      answers: Object.fromEntries(Object.entries(picks).map(([id, p]) => [id, { picks: p }])),
      created_at: new Date().toISOString(),
    });
    setSelectedId(null);
    setMode("joined");
    // On a phone the summary sheet covers the lower half, so bring the graph to the top of the screen.
    if (window.matchMedia("(max-width: 767px)").matches) graphBox.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const startOver = () => {
    setVisitor(null);
    setName("");
    setPicks({});
    setMode("intro");
  };

  return (
    <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden md:min-h-[max(46rem,100svh)]">
      <div
        aria-hidden
        className="hero-glow pointer-events-none absolute inset-0 -z-10"
      />

      <header className="relative z-10 flex items-center justify-between px-5 pt-5 md:px-10 md:pt-8">
        <Logo size={32} className="text-lg" />
        <div className="flex items-center gap-2">
          <a href="#create" className="hidden rounded-full px-3 py-2 text-sm font-medium text-dp-purple hover:text-dp-fg sm:block">
            Create an event
          </a>
          <ThemeToggle />
        </div>
      </header>

      <div className="relative z-10 px-5 pt-6 md:flex md:flex-1 md:flex-col md:justify-center md:px-10 md:pt-0 md:pb-16 md:w-[46%] lg:w-[42%]">
        <h1 className="text-[2.35rem] font-semibold leading-[1.05] tracking-[-0.035em] text-balance md:text-5xl lg:text-[4rem]">
          Turn a room of <span className="text-dp-purple">strangers</span> into <span className="text-dp-yellow">conversations</span>.
        </h1>
        <p className="mt-4 max-w-[34rem] text-pretty text-dp-fg/80 md:mt-6 md:text-lg">
          Attendees scan a QR code, answer a few quick questions, and see who in the room shares their{" "}
          <Kw color={KINDS.role?.color}>work</Kw>, <Kw color={KINDS.into?.color}>interests</Kw> and{" "}
          <Kw color={KINDS.working_on?.color}>projects</Kw>. The shared topic is the conversation starter.
        </p>

        {mode === "intro" && (
          <div className="mt-6 flex gap-3 md:mt-8">
            <TryButton onClick={() => setMode("join")} />
            <CreateButton />
          </div>
        )}

        {mode !== "intro" && (
          <div
            role="dialog"
            aria-label={mode === "join" ? "Add yourself to the demo" : "You’re on the demo graph"}
            className="fixed inset-x-0 bottom-0 z-30 max-h-[78svh] overflow-y-auto rounded-t-3xl border-t border-dp-pink/40 bg-dp-bg/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgb(0_0_0/0.45)] backdrop-blur-md md:static md:z-auto md:mt-8 md:max-h-none md:max-w-[30rem] md:rounded-2xl md:border md:bg-dp-selection/30 md:p-6 md:shadow-[0_18px_50px_rgb(0_0_0/0.35)]"
          >
            {mode === "join" ? (
              <form onSubmit={join} className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold">Add yourself to the demo</h2>
                    <p className="text-sm text-dp-comment">Only on this screen. Nothing is saved.</p>
                  </div>
                  <CloseButton onClick={() => setMode("intro")} label="Close" />
                </div>
                <label className="block space-y-2">
                  <span className="font-medium">Your name</span>
                  <input className="input" value={name} maxLength={40} autoFocus placeholder="First name is fine" onChange={(e) => setName(e.target.value)} />
                </label>
                {PICK_QUESTIONS.map((q) => {
                  const color = KINDS[q.id].color;
                  const cur = picks[q.id] ?? [];
                  return (
                    <fieldset key={q.id} className="space-y-2">
                      <legend className="mb-2 flex w-full items-center gap-2 font-medium">
                        <KindMark kind={q.id} />
                        {q.prompt}
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {q.options!.map((o) => {
                          const on = cur.includes(o);
                          return (
                            <button
                              key={o}
                              type="button"
                              aria-pressed={on}
                              disabled={!on && cur.length >= (q.max ?? 1)}
                              onClick={() => toggle(q, o)}
                              className="h-10 rounded-full border px-3.5 text-sm font-medium transition-colors disabled:opacity-35"
                              style={on ? { background: color, borderColor: color, color: VARS.bg } : { borderColor: mix(color, 35), color }}
                            >
                              {o}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  );
                })}
                <button
                  disabled={!canJoin}
                  className="h-12 w-full rounded-xl bg-dp-yellow font-semibold text-dp-bg transition-opacity disabled:opacity-40"
                >
                  {canJoin ? "Join the demo graph" : "Add your name and a pick or two"}
                </button>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-dp-yellow">You’re on the graph</p>
                    <h2 className="text-xl font-semibold">
                      {matches.length ? `Hi ${visitor?.name}, go and say hello to` : `Hi ${visitor?.name}`}
                    </h2>
                  </div>
                  <CloseButton onClick={startOver} label="Remove me from the demo" />
                </div>
                {matches.length > 0 ? (
                  <ul className="space-y-2">
                    {matches.map(({ person, shared }) => (
                      <li key={person.id}>
                        <button
                          onClick={() => setSelectedId(person.id)}
                          className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-dp-selection/60 px-3.5 py-2.5 text-left transition hover:bg-dp-selection"
                        >
                          <span className="font-semibold">{person.name}</span>
                          <span className="flex flex-wrap gap-1.5">
                            {shared.map((t) => (
                              <TopicChip key={t.key} topic={t} />
                            ))}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-dp-comment">Nobody in this demo room shares your picks yet. In a real room, someone usually does.</p>
                )}
                <div className="flex flex-wrap gap-3">
                  <a href="#create" className="flex h-12 flex-1 items-center justify-center rounded-xl bg-dp-purple px-5 font-semibold text-dp-bg">
                    Make one for your event
                  </a>
                  <button onClick={startOver} className="h-12 rounded-xl border border-dp-comment/40 px-4 text-sm hover:border-dp-pink">
                    Start over
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div ref={graphBox} className="relative min-h-[22rem] flex-1 md:absolute md:inset-y-0 md:right-0 md:left-[42%] md:min-h-0 lg:left-[40%]">
        <Graph
          people={people}
          topicsById={topicsById}
          kinds={graphKinds}
          connections={DEMO_CONNECTIONS}
          meId={visitor ? YOU : null}
          selectedId={selectedId}
          onSelect={setSelectedId}
          zoomable={false}
        />
        <Legend />
        <p className="pointer-events-none absolute bottom-3 left-5 rounded-full bg-dp-bg/80 px-3 py-1 text-xs text-dp-comment md:bottom-6 md:left-auto md:right-6">
          Demo: {PEOPLE.length} made-up people. Tap anyone.
        </p>
      </div>


      {selectedId && (
        <Selection
          id={selectedId}
          people={people}
          topicsById={topicsById}
          youKeys={new Set((topicsById.get(YOU) ?? []).map((t) => t.key))}
          onPick={setSelectedId}
          onClose={() => setSelectedId(null)}
        />
      )}
    </section>
  );
}

function Kw({ color, children }: { color?: string; children: React.ReactNode }) {
  return (
    <span className="font-medium" style={{ color }}>
      {children}
    </span>
  );
}

function TryButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="h-12 flex-1 rounded-xl bg-dp-pink px-5 font-semibold text-dp-bg transition hover:brightness-110 md:flex-none">
      Try the demo
    </button>
  );
}

function CreateButton() {
  return (
    <a
      href="#create"
      className="flex h-12 flex-1 items-center justify-center rounded-xl border border-dp-purple/60 px-5 font-semibold text-dp-purple transition hover:bg-dp-purple hover:text-dp-bg md:flex-none"
    >
      Create event
    </a>
  );
}

function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="-m-2 grid size-11 shrink-0 place-items-center rounded-full text-dp-comment hover:text-dp-fg">
      <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M5 5l10 10M15 5L5 15" />
      </svg>
    </button>
  );
}

function KindMark({ kind, size = 14 }: { kind: string; size?: number }) {
  const k = KINDS[kind];
  if (!k) return null;
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden className="shrink-0">
      <path d={svgPath(k.shape, 10, 10, 7)} fill={k.color} />
    </svg>
  );
}

function TopicChip({ topic }: { topic: Topic }) {
  const color = KINDS[topic.kind]?.color ?? VARS.comment;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: mix(color, 14), color }}>
      <KindMark kind={topic.kind} size={10} />
      {topic.label}
    </span>
  );
}

function Legend() {
  return (
    <ul className="pointer-events-none absolute top-24 right-6 hidden flex-col gap-1.5 text-xs text-dp-fg/75 md:flex">
      <li className="flex items-center gap-2">
        <svg viewBox="0 0 20 20" width={12} height={12} aria-hidden>
          <circle cx="10" cy="10" r="7" fill={VARS.purple} />
        </svg>
        Person
      </li>
      {QUESTIONS.filter((q) => q.topic).map((q) => (
        <li key={q.id} className="flex items-center gap-2">
          <KindMark kind={q.id} size={12} />
          {q.label}
        </li>
      ))}
      <li className="flex items-center gap-2">
        <svg viewBox="0 0 20 20" width={12} height={12} aria-hidden>
          <path d="M2 10h16" stroke={VARS.yellow} strokeWidth="3" strokeDasharray="4 3" />
        </svg>
        Met
      </li>
    </ul>
  );
}

/** What the visitor tapped: a person and their topics, or a topic and its people. */
function Selection({
  id,
  people,
  topicsById,
  youKeys,
  onPick,
  onClose,
}: {
  id: string;
  people: Participant[];
  topicsById: Map<string, Topic[]>;
  youKeys: Set<string>;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const person = people.find((p) => p.id === id);
  let body: React.ReactNode = null;

  if (person) {
    const topics = topicsById.get(person.id) ?? [];
    const role = answersOf(person).role?.text;
    const isYou = person.id === YOU;
    body = (
      <>
        <p className="text-lg font-semibold">{isYou ? `${person.name} (you)` : person.name}</p>
        {role && <p className="text-sm text-dp-comment">{role}</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {topics.map((t) => (
            <button key={t.key} onClick={() => onPick(topicNodeId(t.key))} className={!isYou && youKeys.has(t.key) ? "rounded-full ring-2 ring-dp-yellow" : "rounded-full"}>
              <TopicChip topic={t} />
            </button>
          ))}
        </div>
        {!isYou && youKeys.size > 0 && topics.some((t) => youKeys.has(t.key)) && (
          <p className="mt-3 text-xs text-dp-yellow">Ringed: what you have in common.</p>
        )}
      </>
    );
  } else {
    const entry = [...topicsById].flatMap(([pid, ts]) => ts.filter((t) => topicNodeId(t.key) === id).map((t) => ({ pid, t })));
    if (!entry.length) return null;
    const topic = entry[0].t;
    const kind = KINDS[topic.kind];
    body = (
      <>
        <p className="flex items-center gap-2 text-xs font-medium" style={{ color: kind?.color }}>
          <KindMark kind={topic.kind} size={11} />
          {kind?.label}
        </p>
        <p className="text-lg font-semibold">{topic.label}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {entry.map(({ pid }) => {
            const p = people.find((x) => x.id === pid)!;
            return (
              <button
                key={pid}
                onClick={() => onPick(pid)}
                className={`rounded-full px-3 py-1 text-sm ${pid === YOU ? "bg-dp-yellow font-semibold text-dp-bg" : "bg-dp-selection hover:bg-dp-purple hover:text-dp-bg"}`}
              >
                {pid === YOU ? "You" : p.name}
              </button>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <div className="fixed inset-x-3 bottom-3 z-40 rounded-2xl border border-dp-purple/40 bg-dp-bg/95 p-4 pr-12 shadow-[0_16px_40px_rgb(0_0_0/0.5)] backdrop-blur-md md:absolute md:inset-x-auto md:right-6 md:bottom-16 md:w-80">
      <div className="absolute top-2 right-2">
        <CloseButton onClick={onClose} label="Close" />
      </div>
      {body}
    </div>
  );
}
