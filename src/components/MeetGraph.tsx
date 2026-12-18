"use client";

import dynamic from "next/dynamic";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { DEMO_CONNECTIONS, DEMO_UNTIL, demoPeople } from "@/lib/demo";
import { saveMe, useMe } from "@/lib/identity";
import { supabase, type Connection, type EventInfo, type Participant } from "@/lib/supabase";
import { answersOf, questionsOf, safeHref, type Question } from "@/lib/questions";
import { participantTopics, topicNodeId, type Topic, type TopicAliases } from "@/lib/topics";
import { usePalette, VARS as DP } from "./colors";
import { fallbackKind, kindStyles, type Kinds } from "./kinds";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { svgPath, type Shape } from "./shapes";
import JoinForm, { TopicTag } from "./JoinForm";
import Link from "next/link";
import JoinQR from "./JoinQR";
import SidePanel from "./SidePanel";

const Graph = dynamic(() => import("./Graph"), { ssr: false });

/** The event's questions and how their topics look, for the cards below the graph. */
const Form = createContext<{ questions: Question[]; kinds: Kinds }>({ questions: [], kinds: {} });
const useForm = () => useContext(Form);
const kindOf = (kinds: Kinds, kind: string) => kinds[kind] ?? fallbackKind(DP);

/** The line under a name: the first short-answer question's answer ("Designer at a fintech"). */
function subtitle(p: Participant, questions: Question[]) {
  const a = answersOf(p);
  for (const q of questions) if (q.type === "text" && a[q.id]?.text) return a[q.id].text;
  return null;
}

const addRow = <T extends { id: string }>(prev: T[], row: T) => (prev.some((x) => x.id === row.id) ? prev : [...prev, row]);

export default function MeetGraph({ event }: { event: EventInfo }) {
  const [livePeople, setPeople] = useState<Participant[]>([]);
  const [liveConnections, setConnections] = useState<Connection[]>([]);
  const myself = useMe(event.slug);
  const meId = myself?.id ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Phone only: whether the bottom sheet is open. Picking someone on the graph opens it.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const select = (id: string | null) => {
    setSelectedId(id);
    setSheetOpen(id !== null);
  };
  const [loading, setLoading] = useState(true);
  // The server sent the questions with the page; organiser edits arrive live.
  const [questions, setQuestions] = useState<Question[]>(() => questionsOf(event));
  const [aliases, setAliases] = useState<TopicAliases | null>(event.topic_aliases ?? null);
  // The organiser deleted the event, or it expired, while this page was open (or just before it loaded).
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [e, p, c] = await Promise.all([
        supabase
          .from("events")
          .select("questions, topic_aliases")
          .eq("id", event.id)
          .maybeSingle<{ questions: Question[] | null; topic_aliases: TopicAliases | null }>(),
        supabase.from("participants").select("*").eq("event_id", event.id).order("created_at"),
        supabase.from("connections").select("*").eq("event_id", event.id),
      ]);
      if (!active) return;
      if (e.data) {
        setQuestions(questionsOf(e.data));
        setAliases(e.data.topic_aliases);
      } else if (!e.error) setEnded(true);
      if (p.data) setPeople(p.data);
      if (c.data) setConnections(c.data);
      setLoading(false);
    };
    load();

    const inEvent = `event_id=eq.${event.id}`;
    // Deletes can't be filtered server-side and carry only the id; ids from other events simply match nothing.
    const channel = supabase
      .channel(`meetgraph:${event.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "participants", filter: inEvent }, ({ new: row }) =>
        setPeople((prev) => addRow(prev, row as Participant)),
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "connections", filter: inEvent }, ({ new: row }) =>
        setConnections((prev) => addRow(prev, row as Connection)),
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "events", filter: `id=eq.${event.id}` }, ({ new: row }) => {
        setQuestions(questionsOf(row as { questions: Question[] | null }));
        setAliases((row as { topic_aliases: TopicAliases | null }).topic_aliases);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "events" }, ({ old }) => {
        if (old.id === event.id) setEnded(true);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "participants" }, ({ old }) => {
        setPeople((prev) => prev.filter((x) => x.id !== old.id));
        setConnections((prev) => prev.filter((c) => c.source !== old.id && c.target !== old.id));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "connections" }, ({ old }) =>
        setConnections((prev) => prev.filter((x) => x.id !== old.id)),
      )
      // Anything that changed before the channel opened (or while a phone slept) is missed: reload on every (re)connect.
      .subscribe((status) => {
        if (status === "SUBSCRIBED") load();
      });
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [event.id]);

  // Demo profiles fill the empty room at the start and drop out once enough real people join.
  const showDemo = !loading && livePeople.length < DEMO_UNTIL;
  const demo = useMemo(() => demoPeople(questions), [questions]);
  const people = useMemo(() => (showDemo ? [...livePeople, ...demo] : livePeople), [showDemo, livePeople, demo]);
  // CSS-variable colours for the HTML; the canvas needs real hexes for the current theme.
  const kinds = useMemo(() => kindStyles(questions, DP), [questions]);
  const palette = usePalette();
  const graphKinds = useMemo(() => kindStyles(questions, palette), [questions, palette]);
  const connections = useMemo(() => (showDemo ? [...liveConnections, ...DEMO_CONNECTIONS] : liveConnections), [showDemo, liveConnections]);

  const topicsById = useMemo(() => new Map(people.map((p) => [p.id, participantTopics(p, questions, aliases)])), [people, questions, aliases]);
  const me = people.find((p) => p.id === meId) ?? null;
  const myKeys = useMemo(() => new Set((meId ? topicsById.get(meId) : [])?.map((t) => t.key)), [topicsById, meId]);

  const selectedPerson = people.find((p) => p.id === selectedId) ?? null;
  const selectedTopic = useMemo(() => {
    if (!selectedId?.startsWith("t:")) return null;
    const topic = [...topicsById.values()].flat().find((x) => topicNodeId(x.key) === selectedId);
    if (!topic) return null;
    return { topic, people: people.filter((p) => topicsById.get(p.id)?.some((x) => x.key === topic.key)) };
  }, [selectedId, topicsById, people]);

  const metIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of connections) {
      if (c.source === meId) s.add(c.target);
      if (c.target === meId) s.add(c.source);
    }
    return s;
  }, [connections, meId]);

  const sharedWithMe = (p: Participant) => (topicsById.get(p.id) ?? []).filter((t) => myKeys.has(t.key));

  const suggestions = useMemo(() => {
    if (!me) return [];
    return people
      .filter((p) => p.id !== me.id && !p.demo && !metIds.has(p.id))
      .map((p) => ({ p, shared: (topicsById.get(p.id) ?? []).filter((t) => myKeys.has(t.key)) }))
      .filter((x) => x.shared.length > 0)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, 5);
  }, [me, people, metIds, topicsById, myKeys]);

  const onJoined = (p: Participant, key: string) => {
    saveMe(event.slug, { id: p.id, key });
    setPeople((prev) => addRow(prev, p));
    // Fold the sheet away so a phone sees itself land on the graph.
    setSheetOpen(false);
  };

  /** Remove yourself: profile and links go for everyone, live. */
  const leave = async () => {
    if (!myself?.key) return false;
    const { data, error } = await supabase.rpc("leave_event", { p_participant: myself.id, p_key: myself.key });
    if (error || !data) return false;
    setPeople((prev) => prev.filter((x) => x.id !== myself.id));
    setConnections((prev) => prev.filter((c) => c.source !== myself.id && c.target !== myself.id));
    saveMe(event.slug, null);
    setSelectedId(null);
    return true;
  };

  // Kinds that appear on the graph right now, so the legend never lists a shape you can't find.
  const kindsShown = useMemo(() => {
    const present = new Set<string>();
    for (const ts of topicsById.values()) for (const t of ts) present.add(t.kind);
    return Object.keys(kinds).filter((k) => present.has(k));
  }, [topicsById, kinds]);

  const markMet = async (otherId: string) => {
    if (!meId || metIds.has(otherId) || otherId.startsWith("demo-")) return;
    const { data, error } = await supabase
      .from("connections")
      .insert({ event_id: event.id, source: meId, target: otherId })
      .select()
      .single();
    if (data) setConnections((prev) => addRow(prev, data));
    if (error) console.error(error);
  };

  const metCount = new Set(liveConnections.map((c) => [c.source, c.target].sort().join("|"))).size;

  if (ended)
    return (
      <main className="grid min-h-dvh place-items-center p-8 text-center">
        <div className="max-w-md space-y-3">
          <Logo size={48} withName={false} className="mx-auto" />
          <h1 className="text-3xl font-semibold">
            <span className="text-dp-purple">{event.name}</span> has ended
          </h1>
          <p className="text-dp-comment">The organiser closed this event, and everyone’s answers have been deleted.</p>
          <Link href="/" className="inline-block text-dp-cyan underline underline-offset-2">
            Go to MeetGraph
          </Link>
        </div>
      </main>
    );

  return (
    <Form.Provider value={{ questions, kinds }}>
    <main className="flex h-dvh flex-col md:flex-row">
      <section className="relative flex-1 overflow-hidden">
        <div className="hero-glow pointer-events-none absolute inset-0" aria-hidden />

        {/* Phone: one slim bar. Laptop: the big title block. */}
        <header className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 bg-linear-to-b from-dp-bg from-55% to-transparent px-4 pt-3 pb-6 md:hidden">
          <Link href="/" aria-label="MeetGraph home" className="shrink-0">
            <Logo size={30} withName={false} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg leading-tight font-semibold tracking-tight">{event.name}</h1>
            <p className="flex items-center gap-2 text-xs">
              <span className="font-medium text-dp-purple">
                {livePeople.length} {livePeople.length === 1 ? "person" : "people"}
              </span>
              <span className="font-medium text-dp-yellow">{metCount} met</span>
              {showDemo && <span className="truncate text-dp-comment">+ {demo.length} demo</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLegendOpen((o) => !o)}
            aria-expanded={legendOpen}
            className={`h-9 shrink-0 rounded-full border px-3 text-xs font-medium transition ${legendOpen ? "border-dp-purple bg-dp-purple text-dp-bg" : "border-dp-comment/30 bg-dp-bg/80 text-dp-fg"}`}
          >
            Key
          </button>
          <ThemeToggle small className="bg-dp-bg/80" />
        </header>

        <header className="pointer-events-none absolute top-0 left-0 z-10 hidden p-7 md:block">
          <Link href="/" className="pointer-events-auto mb-2 inline-block text-sm text-dp-fg/85 hover:text-dp-fg">
            <Logo size={22} />
          </Link>
          <h1 className="max-w-md text-4xl font-semibold tracking-tight text-dp-fg">{event.name}</h1>
          <p className="mt-1 max-w-md text-dp-fg/80">See who’s here, what you have in common, and who to talk to next.</p>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-dp-comment">
            <span className="rounded-full bg-dp-purple/15 px-2.5 py-0.5 font-medium text-dp-purple">
              {livePeople.length} {livePeople.length === 1 ? "person" : "people"}
            </span>
            <span className="rounded-full bg-dp-yellow/15 px-2.5 py-0.5 font-medium text-dp-yellow">{metCount} met in person</span>
            {showDemo && <span className="text-xs">{demo.length} demo profiles until {DEMO_UNTIL} people join</span>}
          </p>
        </header>

        <div
          className={`pointer-events-none absolute z-20 flex-wrap items-center gap-x-3 gap-y-1.5 text-dp-fg/85 max-md:inset-x-4 max-md:top-[4.25rem] max-md:rounded-2xl max-md:border max-md:border-dp-selection max-md:bg-dp-bg/95 max-md:p-3 max-md:text-xs max-md:shadow-lg md:bottom-4 md:left-5 md:z-10 md:flex md:max-w-[calc(100%-12rem)] md:gap-x-5 md:text-xs lg:text-sm min-[1600px]:text-base ${legendOpen ? "flex" : "hidden"}`}
        >
          <LegendGroup>
            <Legend shape="circle" color={DP.purple} label="Person" />
            {showDemo && <Legend shape="circle" color={DP.purple} hollow label="Demo person" />}
          </LegendGroup>
          <LegendGroup>
            {kindsShown.map((k) => (
              <Legend key={k} shape={kinds[k].shape} color={kinds[k].color} label={kinds[k].label} />
            ))}
          </LegendGroup>
          <LegendGroup>
            <Legend line color={DP.yellow} label="Met in person" />
            {showDemo && <Legend line dashed color={DP.yellow} label="Demo link" />}
          </LegendGroup>
          <span className="text-dp-fg/60">Bigger shape = more people</span>
          {showDemo && <span className="w-full text-dp-comment md:hidden">Demo profiles disappear once {DEMO_UNTIL} people join.</span>}
        </div>

        {!loading && people.length === 0 && (
          <div className="absolute inset-0 grid place-items-center text-dp-comment">Be the first one on the graph.</div>
        )}

        {/* On a phone the graph sits between the top bar and the folded sheet, so fitting it keeps every node visible. */}
        <div className="absolute inset-x-0 top-16 bottom-32 md:inset-0">
          <Graph people={people} topicsById={topicsById} kinds={graphKinds} connections={connections} meId={meId} selectedId={selectedId} onSelect={select} />
        </div>
        <JoinQR slug={event.slug} eventName={event.name} />
      </section>

      <SidePanel
        open={sheetOpen}
        onOpenChange={(o) => {
          setSheetOpen(o);
          if (!o) setSelectedId(null);
        }}
        label={me ? "You and your matches" : "Join the graph"}
        contentKey={selectedId ?? (me ? "me" : "join")}
        short={!!selectedId}
        peek={
          me ? (
            <button type="button" onClick={() => setSheetOpen(true)} className="flex w-full items-center gap-3 text-left">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-dp-yellow/20 text-lg font-semibold text-dp-yellow">
                {me.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-dp-yellow">You’re on the graph</span>
                <span className="block truncate font-semibold">
                  {suggestions.length ? `${suggestions.length} ${suggestions.length === 1 ? "person" : "people"} to meet` : "See your matches"}
                </span>
              </span>
              <span className="h-11 shrink-0 rounded-xl bg-dp-pink px-4 leading-11 font-semibold text-dp-bg">Open</span>
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  Join <span className="text-dp-purple">{event.name}</span>
                </span>
                <span className="block text-xs text-dp-comment">Takes a minute. Only your name is required.</span>
              </span>
              <button type="button" onClick={() => setSheetOpen(true)} className="h-12 shrink-0 rounded-xl bg-dp-purple px-5 font-semibold text-dp-bg">
                Join
              </button>
            </div>
          )
        }
      >
        <ThemeToggle className="absolute top-0 right-5 hidden md:grid" />
        {selectedPerson ? (
          <PersonCard
            person={selectedPerson}
            topics={topicsById.get(selectedPerson.id) ?? []}
            shared={me && selectedPerson.id !== me.id ? sharedWithMe(selectedPerson) : []}
            me={me}
            met={metIds.has(selectedPerson.id)}
            onMet={() => markMet(selectedPerson.id)}
            onClose={() => select(null)}
          />
        ) : selectedTopic ? (
          <TopicCard topic={selectedTopic.topic} people={selectedTopic.people} meId={meId} onPick={select} onClose={() => select(null)} />
        ) : me ? (
          <MePanel me={me} canLeave={!!myself?.key} onLeave={leave} suggestions={suggestions} metCount={metIds.size} onPick={select} />
        ) : (
          <JoinForm slug={event.slug} expiresAt={event.expires_at} questions={questions} kinds={kinds} onJoined={onJoined} />
        )}
      </SidePanel>
    </main>
    </Form.Provider>
  );
}

function LegendGroup({ children }: { children: React.ReactNode }) {
  return <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 md:gap-x-3">{children}</span>;
}

// Glyphs come from the same shape geometry as the canvas, so the legend always matches the graph.
function Legend({
  color,
  label,
  shape,
  hollow,
  line,
  dashed,
}: {
  color: string;
  label: string;
  shape?: Shape;
  hollow?: boolean;
  line?: boolean;
  dashed?: boolean;
}) {
  return (
    <span className="flex items-center gap-1 whitespace-nowrap md:gap-1.5">
      <svg viewBox="0 0 16 16" className="h-[1.1em] w-[1.1em] shrink-0" aria-hidden>
        {line ? (
          <line x1="1" y1="8" x2="15" y2="8" stroke={color} strokeWidth="2.5" strokeDasharray={dashed ? "3 2.5" : undefined} opacity={dashed ? 0.6 : 1} />
        ) : (
          <path
            d={svgPath(shape ?? "circle", 8, 8, 5.5)}
            fill={hollow ? "none" : color}
            stroke={hollow ? color : "none"}
            strokeWidth="1.4"
            strokeDasharray={hollow ? "2.5 1.8" : undefined}
          />
        )}
      </svg>
      {label}
    </span>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="text-sm text-dp-comment hover:text-dp-fg">
      ← Back
    </button>
  );
}

function TopicList({ topics }: { topics: Topic[] }) {
  const { kinds } = useForm();
  return (
    <div className="flex flex-wrap gap-1.5">
      {topics.map((t) => (
        <TopicTag key={t.key} kind={kindOf(kinds, t.kind)} label={t.label} />
      ))}
    </div>
  );
}

function MePanel({
  me,
  canLeave,
  onLeave,
  suggestions,
  metCount,
  onPick,
}: {
  me: Participant;
  canLeave: boolean;
  onLeave: () => Promise<boolean>;
  suggestions: { p: Participant; shared: Topic[] }[];
  metCount: number;
  onPick: (id: string) => void;
}) {
  const { questions } = useForm();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-medium text-dp-yellow">You’re on the graph</p>
        <h2 className="text-2xl font-semibold text-dp-purple">{me.name}</h2>
        <p className="text-sm text-dp-comment">
          You’ve met {metCount} {metCount === 1 ? "person" : "people"} so far.{" "}
          <button onClick={() => onPick(me.id)} className="text-dp-cyan hover:text-dp-pink">
            View your profile
          </button>
        </p>
      </div>
      <div>
        <h3 className="mb-2 font-semibold text-dp-pink">People you should meet</h3>
        {suggestions.length === 0 ? (
          <p className="text-sm text-dp-comment">No overlaps yet. As more people join, your matches show up here.</p>
        ) : (
          <ul className="space-y-2">
            {suggestions.map(({ p, shared }) => (
              <li key={p.id}>
                <button onClick={() => onPick(p.id)} className="w-full rounded-lg bg-dp-selection p-3 text-left transition hover:ring-2 hover:ring-dp-purple">
                  <p className="font-medium text-dp-fg">{p.name}</p>
                  {subtitle(p, questions) && <p className="text-sm text-dp-comment">{subtitle(p, questions)}</p>}
                  <div className="mt-2">
                    <TopicList topics={shared} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-sm text-dp-comment">Tap anyone or any topic on the graph. After you’ve talked, tap “We met” to draw a live link.</p>
      <LeaveEvent canLeave={canLeave} onLeave={onLeave} />
    </div>
  );
}

function LeaveEvent({ canLeave, onLeave }: { canLeave: boolean; onLeave: () => Promise<boolean> }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy" | "failed">("idle");
  if (!canLeave)
    return (
      <p className="border-t border-dp-selection pt-4 text-xs text-dp-comment">
        Want your profile taken down? Ask the organiser: they can remove it.
      </p>
    );
  return (
    <div className="border-t border-dp-selection pt-4 text-sm">
      {step === "idle" ? (
        <button onClick={() => setStep("confirm")} className="text-dp-comment underline underline-offset-2 hover:text-dp-red">
          Remove me from this graph
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-dp-fg">
            {step === "failed"
              ? "That didn’t work. Check your connection and try again."
              : "Your profile and “We met” links disappear for everyone."}
          </p>
          <div className="flex gap-2">
            <button
              disabled={step === "busy"}
              onClick={async () => {
                setStep("busy");
                if (!(await onLeave())) setStep("failed");
              }}
              className="h-11 rounded-lg bg-dp-red px-4 font-semibold text-dp-bg disabled:opacity-60"
            >
              {step === "busy" ? "Removing…" : "Remove me"}
            </button>
            <button onClick={() => setStep("idle")} className="h-11 rounded-lg px-3 text-dp-fg underline underline-offset-2">
              Keep me
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PersonCard({
  person,
  topics,
  shared,
  me,
  met,
  onMet,
  onClose,
}: {
  person: Participant;
  topics: Topic[];
  shared: Topic[];
  me: Participant | null;
  met: boolean;
  onMet: () => void;
  onClose: () => void;
}) {
  const isMe = me?.id === person.id;
  const { questions } = useForm();
  const sub = subtitle(person, questions);
  const answers = answersOf(person);
  // Text answers beyond the subtitle, and links, in question order; picks already show as topics.
  const details = questions.filter((q) => q.type === "text" && answers[q.id]?.text && answers[q.id].text !== sub);
  const links = questions.flatMap((q) => {
    const href = q.type === "link" ? safeHref(answers[q.id]?.text) : null;
    return href ? [{ q, href }] : [];
  });
  return (
    <div className="space-y-4">
      <BackButton onClick={onClose} />
      <div>
        <h2 className="text-2xl font-semibold text-dp-purple">
          {person.name} {isMe && <span className="text-base font-normal text-dp-comment">(you)</span>}
        </h2>
        {sub && <p className="text-dp-fg">{sub}</p>}
      </div>

      {person.demo && (
        <p className="rounded-lg border border-dashed border-dp-comment p-3 text-sm text-dp-comment">
          Demo profile. This is a made-up person who shows how the graph works. Demo profiles disappear once {DEMO_UNTIL} real people have joined.
        </p>
      )}

      {shared.length > 0 && (
        <div className="tinted rounded-xl p-3" style={{ "--accent": DP.yellow } as React.CSSProperties}>
          <p className="mb-2 text-sm font-medium text-dp-yellow">You both share {shared.length === 1 ? "this" : `these ${shared.length}`}. Start here:</p>
          <TopicList topics={shared} />
        </div>
      )}

      {topics.length > 0 && <TopicList topics={topics} />}

      {details.map((q) => (
        <p key={q.id} className="text-sm">
          <span className="text-dp-comment">{q.label}: </span>
          <span className="text-dp-fg">{answers[q.id].text}</span>
        </p>
      ))}
      {links.map(({ q, href }) => (
        <a key={q.id} href={href} target="_blank" rel="noopener noreferrer nofollow" className="block text-sm text-dp-cyan hover:text-dp-pink">
          {/linkedin\.com/.test(href) ? "LinkedIn profile" : q.label} ↗
        </a>
      ))}

      {!isMe &&
        !person.demo &&
        (me ? (
          <button
            onClick={onMet}
            disabled={met}
            className="w-full rounded-lg bg-dp-purple py-3 font-semibold text-dp-bg transition hover:brightness-110 disabled:bg-dp-green"
          >
            {met ? "✓ You've met" : "🤝 We met"}
          </button>
        ) : (
          <p className="text-sm text-dp-comment">Join the graph to connect with {person.name}.</p>
        ))}
    </div>
  );
}

function TopicCard({
  topic,
  people,
  meId,
  onPick,
  onClose,
}: {
  topic: Topic;
  people: Participant[];
  meId: string | null;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { questions, kinds } = useForm();
  return (
    <div className="space-y-4">
      <BackButton onClick={onClose} />
      <div>
        <p className="flex items-center gap-1.5 text-sm font-medium" style={{ color: kindOf(kinds, topic.kind).color }}>
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
            <path d={svgPath(kindOf(kinds, topic.kind).shape, 8, 8, 5.5)} fill="currentColor" />
          </svg>
          {kindOf(kinds, topic.kind).label}
        </p>
        <h2 className="text-2xl font-semibold text-dp-fg">{topic.label}</h2>
        <p className="text-sm text-dp-comment">
          {people.length} {people.length === 1 ? "person" : "people"}
        </p>
      </div>
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.id}>
            <button onClick={() => onPick(p.id)} className="w-full rounded-lg bg-dp-selection p-3 text-left transition hover:ring-2 hover:ring-dp-purple">
              <span className="font-medium text-dp-fg">{p.name}</span>
              {p.id === meId && <span className="text-dp-comment"> (you)</span>}
              {p.demo && <span className="text-sm italic text-dp-comment"> · demo</span>}
              {subtitle(p, questions) && <p className="text-sm text-dp-comment">{subtitle(p, questions)}</p>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
