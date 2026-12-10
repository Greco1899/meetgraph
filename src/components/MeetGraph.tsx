"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { supabase, type Connection, type Participant } from "@/lib/supabase";
import { colorFor } from "./colors";

const Graph = dynamic(() => import("./Graph"), { ssr: false });

const SUGGESTED = ["AI", "Startups", "Design", "Dev tools", "Data", "Product", "Gaming", "Open source", "Mobile", "Fintech", "Health", "Music"];
const ME_KEY = "meetgraph:me";

const norm = (s: string) => s.trim().toLowerCase();

export default function MeetGraph() {
  const [people, setPeople] = useState<Participant[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setMeId(localStorage.getItem(ME_KEY));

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

  const me = people.find((p) => p.id === meId) ?? null;
  const selected = people.find((p) => p.id === selectedId) ?? null;

  const metIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of connections) {
      if (c.source === meId) s.add(c.target);
      if (c.target === meId) s.add(c.source);
    }
    return s;
  }, [connections, meId]);

  const suggestions = useMemo(() => {
    if (!me) return [];
    const mine = new Set(me.interests.map(norm));
    return people
      .filter((p) => p.id !== me.id && !metIds.has(p.id))
      .map((p) => ({ p, shared: p.interests.filter((i) => mine.has(norm(i))) }))
      .filter((x) => x.shared.length > 0)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, 4);
  }, [me, people, metIds]);

  const onJoined = (p: Participant) => {
    localStorage.setItem(ME_KEY, p.id);
    setMeId(p.id);
    setPeople((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
  };

  const markMet = async (otherId: string) => {
    if (!meId || metIds.has(otherId)) return;
    const { data, error } = await supabase
      .from("connections")
      .insert({ source: meId, target: otherId })
      .select()
      .single();
    if (data) setConnections((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
    if (error) console.error(error);
  };

  const metCount = new Set(connections.map((c) => [c.source, c.target].sort().join("|"))).size;

  return (
    <main className="flex h-dvh flex-col md:flex-row">
      <section className="relative min-h-[55dvh] flex-1 overflow-hidden">
        <header className="pointer-events-none absolute left-0 top-0 z-10 p-5 md:p-7">
          <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">
            Meet<span className="text-sky-300">Graph</span>
          </h1>
          <p className="mt-1 max-w-md text-sm text-slate-300 md:text-base">
            Join, add your interests, and see who you should meet in this room. Live.
          </p>
          <p className="mt-3 text-xs uppercase tracking-widest text-slate-400">
            {people.length} people · {metCount} met in person
          </p>
        </header>
        <div className="pointer-events-none absolute bottom-4 left-5 z-10 flex gap-4 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5 bg-sky-300" /> met in person
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-5 border-t border-dashed border-slate-500" /> shared interests
          </span>
        </div>
        {!loading && people.length === 0 && (
          <div className="absolute inset-0 grid place-items-center text-slate-400">Be the first node on the graph →</div>
        )}
        <Graph
          people={people}
          connections={connections}
          meId={meId}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </section>

      <aside className="w-full shrink-0 overflow-y-auto border-t border-white/10 bg-slate-950/80 p-5 backdrop-blur md:w-[380px] md:border-l md:border-t-0">
        {selected ? (
          <PersonCard
            person={selected}
            me={me}
            met={metIds.has(selected.id)}
            onMet={() => markMet(selected.id)}
            onClose={() => setSelectedId(null)}
          />
        ) : me ? (
          <MePanel me={me} suggestions={suggestions} metCount={metIds.size} onPick={setSelectedId} />
        ) : (
          <JoinForm onJoined={onJoined} />
        )}
      </aside>
    </main>
  );
}

function Chip({ label, active, onClick }: { label: string; active?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm transition ${
        active ? "border-transparent text-slate-950" : "border-white/15 text-slate-300 hover:border-white/40"
      }`}
      style={active ? { background: colorFor(label) } : undefined}
    >
      {label}
    </button>
  );
}

function JoinForm({ onJoined }: { onJoined: (p: Participant) => void }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [lookingFor, setLookingFor] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = (i: string) =>
    setInterests((prev) => (prev.some((x) => norm(x) === norm(i)) ? prev.filter((x) => norm(x) !== norm(i)) : [...prev, i]));

  const addCustom = () => {
    const v = custom.trim();
    if (v && !interests.some((x) => norm(x) === norm(v))) setInterests((p) => [...p, v.slice(0, 24)]);
    setCustom("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || interests.length === 0) {
      setErr("Add your name and at least one interest.");
      return;
    }
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase
      .from("participants")
      .insert({
        name: name.trim().slice(0, 60),
        role: role.trim().slice(0, 80) || null,
        looking_for: lookingFor.trim().slice(0, 120) || null,
        interests,
      })
      .select()
      .single();
    setBusy(false);
    if (error || !data) setErr(error?.message ?? "Something went wrong");
    else onJoined(data);
  };

  const all = [...SUGGESTED, ...interests.filter((i) => !SUGGESTED.some((s) => norm(s) === norm(i)))];

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-white">Join the graph</h2>
        <p className="text-sm text-slate-400">Takes 20 seconds. Then see who shares your interests.</p>
      </div>
      <input className="input" placeholder="Your name *" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      <input className="input" placeholder="What you do (e.g. Founder @ Acme)" value={role} onChange={(e) => setRole(e.target.value)} maxLength={80} />
      <div>
        <p className="mb-2 text-sm text-slate-300">Interests *</p>
        <div className="flex flex-wrap gap-2">
          {all.map((i) => (
            <Chip key={i} label={i} active={interests.some((x) => norm(x) === norm(i))} onClick={() => toggle(i)} />
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            className="input"
            placeholder="Add your own…"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
          />
          <button type="button" onClick={addCustom} className="rounded-lg border border-white/15 px-3 text-sm text-slate-300 hover:border-white/40">
            Add
          </button>
        </div>
      </div>
      <input className="input" placeholder="Looking for… (cofounder, hires, feedback)" value={lookingFor} onChange={(e) => setLookingFor(e.target.value)} maxLength={120} />
      {err && <p className="text-sm text-rose-400">{err}</p>}
      <button disabled={busy} className="w-full rounded-lg bg-sky-300 py-2.5 font-semibold text-slate-950 transition hover:bg-sky-200 disabled:opacity-50">
        {busy ? "Joining…" : "Add me to the graph"}
      </button>
    </form>
  );
}

function MePanel({
  me,
  suggestions,
  metCount,
  onPick,
}: {
  me: Participant;
  suggestions: { p: Participant; shared: string[] }[];
  metCount: number;
  onPick: (id: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs uppercase tracking-widest text-slate-400">You're on the graph</p>
        <h2 className="text-xl font-semibold text-white">{me.name}</h2>
        <p className="text-sm text-slate-400">You've met {metCount} {metCount === 1 ? "person" : "people"} so far.</p>
      </div>
      <div>
        <h3 className="mb-2 font-medium text-white">People you should meet</h3>
        {suggestions.length === 0 ? (
          <p className="text-sm text-slate-400">No matches yet. As more people join, they'll show up here.</p>
        ) : (
          <ul className="space-y-2">
            {suggestions.map(({ p, shared }) => (
              <li key={p.id}>
                <button
                  onClick={() => onPick(p.id)}
                  className="w-full rounded-lg border border-white/10 p-3 text-left transition hover:border-sky-300/60"
                >
                  <p className="font-medium text-white">{p.name}</p>
                  {p.role && <p className="text-sm text-slate-400">{p.role}</p>}
                  <p className="mt-1 text-xs text-sky-300">Shared: {shared.join(", ")}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-sm text-slate-500">Tap anyone on the graph. Once you've talked, tap "We met" to draw a live connection.</p>
    </div>
  );
}

function PersonCard({
  person,
  me,
  met,
  onMet,
  onClose,
}: {
  person: Participant;
  me: Participant | null;
  met: boolean;
  onMet: () => void;
  onClose: () => void;
}) {
  const isMe = me?.id === person.id;
  const mine = new Set((me?.interests ?? []).map(norm));
  return (
    <div className="space-y-4">
      <button onClick={onClose} className="text-sm text-slate-400 hover:text-white">
        ← Back
      </button>
      <div>
        <h2 className="text-2xl font-semibold text-white">
          {person.name} {isMe && <span className="text-base text-slate-400">(you)</span>}
        </h2>
        {person.role && <p className="text-slate-300">{person.role}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {person.interests.map((i) => (
          <Chip key={i} label={i} active={isMe || mine.has(norm(i))} />
        ))}
      </div>
      {person.looking_for && (
        <p className="text-sm text-slate-300">
          <span className="text-slate-500">Looking for: </span>
          {person.looking_for}
        </p>
      )}
      {!isMe &&
        (me ? (
          <button
            onClick={onMet}
            disabled={met}
            className="w-full rounded-lg bg-sky-300 py-2.5 font-semibold text-slate-950 transition hover:bg-sky-200 disabled:bg-emerald-400/90"
          >
            {met ? "✓ You've met" : "🤝 We met"}
          </button>
        ) : (
          <p className="text-sm text-slate-400">Join the graph to connect with {person.name}.</p>
        ))}
    </div>
  );
}
