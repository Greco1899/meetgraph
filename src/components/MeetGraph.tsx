"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DEMO_CONNECTIONS, DEMO_PEOPLE, DEMO_UNTIL } from "@/lib/demo";
import { supabase, type Connection, type Participant } from "@/lib/supabase";
import { isLinkTopic, KIND_LABEL, participantTopics, topicNodeId, type Topic, type TopicKind } from "@/lib/topics";
import { DP, KIND_COLOR } from "./colors";
import { KIND_SHAPE, svgPath, type Shape } from "./shapes";
import JoinForm, { TopicTag } from "./JoinForm";
import Link from "next/link";
import JoinQR from "./JoinQR";

const Graph = dynamic(() => import("./Graph"), { ssr: false });

const ME_KEY = "meetgraph:me";
const noop = () => () => {};

export default function MeetGraph() {
  const [livePeople, setPeople] = useState<Participant[]>([]);
  const [liveConnections, setConnections] = useState<Connection[]>([]);
  const storedMeId = useSyncExternalStore(noop, () => localStorage.getItem(ME_KEY), () => null);
  const [joinedId, setJoinedId] = useState<string | null>(null);
  const meId = joinedId ?? storedMeId;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [p, c] = await Promise.all([
        supabase.from("participants").select("*").order("created_at"),
        supabase.from("connections").select("*"),
      ]);
      if (p.data) setPeople(p.data);
      if (c.data) setConnections(c.data);
      setLoading(false);
    };
    load();

    const channel = supabase
      .channel("meetgraph")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "participants" }, ({ new: row }) =>
        setPeople((prev) => (prev.some((x) => x.id === row.id) ? prev : [...prev, row as Participant])),
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "connections" }, ({ new: row }) =>
        setConnections((prev) => (prev.some((x) => x.id === row.id) ? prev : [...prev, row as Connection])),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Demo profiles fill the empty room at the start and drop out once enough real people join.
  const showDemo = !loading && livePeople.length < DEMO_UNTIL;
  const people = useMemo(() => (showDemo ? [...livePeople, ...DEMO_PEOPLE] : livePeople), [showDemo, livePeople]);
  const connections = useMemo(() => (showDemo ? [...liveConnections, ...DEMO_CONNECTIONS] : liveConnections), [showDemo, liveConnections]);

  const topicsById = useMemo(() => new Map(people.map((p) => [p.id, participantTopics(p)])), [people]);
  const me = people.find((p) => p.id === meId) ?? null;
  const myKeys = useMemo(() => new Set((meId ? topicsById.get(meId) : [])?.filter(isLinkTopic).map((t) => t.key)), [topicsById, meId]);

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

  const onJoined = (p: Participant) => {
    localStorage.setItem(ME_KEY, p.id);
    setJoinedId(p.id);
    setPeople((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
  };

  const markMet = async (otherId: string) => {
    if (!meId || metIds.has(otherId) || otherId.startsWith("demo-")) return;
    const { data, error } = await supabase.from("connections").insert({ source: meId, target: otherId }).select().single();
    if (data) setConnections((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
    if (error) console.error(error);
  };

  const metCount = new Set(liveConnections.map((c) => [c.source, c.target].sort().join("|"))).size;

  return (
    <main className="flex h-dvh flex-col md:flex-row">
      <section className="relative min-h-[50dvh] flex-1 overflow-hidden">
        <header className="pointer-events-none absolute left-0 top-0 z-10 p-5 md:p-7">
          <h1 className="text-3xl font-semibold tracking-tight text-dp-fg md:text-4xl">
            Meet<span className="text-dp-purple">Graph</span>
            <span className="block text-xl md:text-2xl">Who did you miss at the event?</span>
          </h1>
          <p className="mt-1 max-w-md text-sm text-dp-fg/80 md:text-base">
            Find attendees who share your interests and start the conversation you missed.
          </p>
          <p className="mt-3 text-xs uppercase tracking-widest text-dp-comment">
            {livePeople.length} {livePeople.length === 1 ? "person" : "people"} · {metCount} met in person
            {showDemo && <span> · {DEMO_PEOPLE.length} demo profiles until {DEMO_UNTIL} people join</span>}
          </p>
          <Link href="/photos" className="pointer-events-auto mt-2 inline-block text-sm text-dp-cyan underline">Event photos</Link>
        </header>

        <div className="pointer-events-none absolute bottom-4 left-5 z-10 flex max-w-[calc(100%-2.5rem)] flex-wrap items-center gap-x-3 gap-y-1 text-[11px] md:max-w-[calc(100%-12rem)] md:gap-x-5 md:gap-y-1.5 md:text-xs text-dp-fg/85 lg:text-sm min-[1600px]:text-base">
          <LegendGroup>
            <Legend shape="circle" color={DP.purple} label="Person" />
            {showDemo && <Legend shape="circle" color={DP.purple} hollow label="Demo person" />}
          </LegendGroup>
          <LegendGroup>
            {(Object.keys(KIND_LABEL) as TopicKind[]).map((k) => (
              <Legend key={k} shape={KIND_SHAPE[k]} color={KIND_COLOR[k]} label={KIND_LABEL[k]} />
            ))}
          </LegendGroup>
          <LegendGroup>
            <Legend line color={DP.yellow} label="Met in person" />
            {showDemo && <span className="hidden md:contents"><Legend line dashed color={DP.yellow} label="Demo link" /></span>}
          </LegendGroup>
          <span className="hidden text-dp-fg/60 md:inline">Bigger shape = more people</span>
        </div>

        {!loading && people.length === 0 && (
          <div className="absolute inset-0 grid place-items-center text-dp-comment">Be the first one on the graph.</div>
        )}

        <Graph people={people} connections={connections} meId={meId} selectedId={selectedId} onSelect={setSelectedId} />
        <JoinQR />
      </section>

      <aside className="w-full shrink-0 overflow-y-auto border-t border-dp-comment/30 bg-dp-bg p-5 md:w-[400px] md:border-l md:border-t-0">
        {selectedPerson ? (
          <PersonCard
            person={selectedPerson}
            topics={topicsById.get(selectedPerson.id) ?? []}
            shared={me && selectedPerson.id !== me.id ? sharedWithMe(selectedPerson) : []}
            me={me}
            met={metIds.has(selectedPerson.id)}
            onMet={() => markMet(selectedPerson.id)}
            onClose={() => setSelectedId(null)}
          />
        ) : selectedTopic ? (
          <TopicCard topic={selectedTopic.topic} people={selectedTopic.people} meId={meId} onPick={setSelectedId} onClose={() => setSelectedId(null)} />
        ) : me ? (
          <MePanel me={me} suggestions={suggestions} metCount={metIds.size} onPick={setSelectedId} />
        ) : (
          <JoinForm onJoined={onJoined} />
        )}
      </aside>
    </main>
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
  return (
    <div className="flex flex-wrap gap-1.5">
      {topics.map((t) => (
        <TopicTag key={t.key} kind={t.kind} label={t.label} />
      ))}
    </div>
  );
}

function MePanel({
  me,
  suggestions,
  metCount,
  onPick,
}: {
  me: Participant;
  suggestions: { p: Participant; shared: Topic[] }[];
  metCount: number;
  onPick: (id: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs uppercase tracking-widest text-dp-comment">You’re on the graph</p>
        <h2 className="text-xl font-semibold text-dp-purple">{me.name}</h2>
        <p className="text-sm text-dp-comment">
          You’ve met {metCount} {metCount === 1 ? "person" : "people"} so far.{" "}
          <button onClick={() => onPick(me.id)} className="text-dp-cyan hover:text-dp-pink">
            View your profile
          </button>
        </p>
      </div>
      <div>
        <h3 className="mb-2 font-medium text-dp-fg">People you should meet</h3>
        {suggestions.length === 0 ? (
          <p className="text-sm text-dp-comment">No overlaps yet. As more people join, your matches show up here.</p>
        ) : (
          <ul className="space-y-2">
            {suggestions.map(({ p, shared }) => (
              <li key={p.id}>
                <button onClick={() => onPick(p.id)} className="w-full rounded-lg bg-dp-selection p-3 text-left transition hover:ring-2 hover:ring-dp-purple">
                  <p className="font-medium text-dp-fg">{p.name}</p>
                  {p.role && <p className="text-sm text-dp-comment">{p.role}</p>}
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
  return (
    <div className="space-y-4">
      <BackButton onClick={onClose} />
      <div>
        <h2 className="text-2xl font-semibold text-dp-purple">
          {person.name} {isMe && <span className="text-base font-normal text-dp-comment">(you)</span>}
        </h2>
        {person.role && <p className="text-dp-fg">{person.role}</p>}
      </div>

      {person.demo && (
        <p className="rounded-lg border border-dashed border-dp-comment p-3 text-sm text-dp-comment">
          Demo profile. This is a made-up person who shows how the graph works. Demo profiles disappear once {DEMO_UNTIL} real people have joined.
        </p>
      )}

      {shared.length > 0 && (
        <div className="rounded-lg bg-dp-selection p-3">
          <p className="mb-2 text-sm font-medium text-dp-yellow">You both share {shared.length === 1 ? "this" : `these ${shared.length}`}. Start here:</p>
          <TopicList topics={shared} />
        </div>
      )}

      {topics.length > 0 && <TopicList topics={topics} />}

      {person.working_on && (
        <p className="text-sm">
          <span className="text-dp-comment">Building: </span>
          <span className="text-dp-fg">{person.working_on}</span>
        </p>
      )}
      {person.keyboard && (
        <p className="text-sm">
          <span className="text-dp-comment">Mechanical keyboard: </span>
          <span className="text-dp-fg">{person.keyboard === "must-have" ? "Must-have ⌨️" : "Meh"}</span>
        </p>
      )}
      {person.linkedin && (
        <a href={person.linkedin} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-dp-cyan hover:text-dp-pink">
          LinkedIn profile ↗
        </a>
      )}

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
  return (
    <div className="space-y-4">
      <BackButton onClick={onClose} />
      <div>
        <p className="text-xs uppercase tracking-widest" style={{ color: KIND_COLOR[topic.kind] }}>
          {KIND_LABEL[topic.kind]}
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
              {p.role && <p className="text-sm text-dp-comment">{p.role}</p>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
