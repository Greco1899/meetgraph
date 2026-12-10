"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import type { Connection, Participant } from "@/lib/supabase";
import { participantTopics, topicNodeId, type TopicKind } from "@/lib/topics";
import { DP, KIND_COLOR, ME_COLOR, MET_COLOR, PERSON_COLOR } from "./colors";

// Hide one-person topics once the room is busy, so the big screen stays readable.
const SINGLETON_TOPIC_LIMIT = 12;

type GNode = {
  id: string;
  type: "person" | "topic";
  label: string;
  kind?: TopicKind;
  count: number;
  demo?: boolean;
  x?: number;
  y?: number;
};
type GLink = { source: string; target: string; kind: "met" | TopicKind; demo?: boolean };

export default function Graph({
  people,
  connections,
  meId,
  selectedId,
  onSelect,
}: {
  people: Participant[];
  connections: Connection[];
  meId: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const fg = useRef<ForceGraphMethods | undefined>(undefined);
  const [size, setSize] = useState({ w: 800, h: 600 });

  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  // Keep node objects stable across updates so the simulation keeps positions.
  const [nodeCache] = useState(() => new Map<string, GNode>());

  const data = useMemo(() => {
    const node = (id: string, init: Omit<GNode, "id">) => {
      const n = nodeCache.get(id) ?? { id, ...init };
      Object.assign(n, { label: init.label, count: init.count, kind: init.kind, demo: init.demo });
      nodeCache.set(id, n);
      return n;
    };

    const topics = new Map<string, { kind: TopicKind; label: string; people: string[] }>();
    for (const p of people) {
      for (const t of participantTopics(p)) {
        const entry = topics.get(t.key) ?? { kind: t.kind, label: t.label, people: [] };
        entry.people.push(p.id);
        topics.set(t.key, entry);
      }
    }

    const nodes: GNode[] = [];
    const links: GLink[] = [];
    const ids = new Set(people.map((p) => p.id));
    const demoIds = new Set(people.filter((p) => p.demo).map((p) => p.id));
    const degree = new Map<string, number>();
    const bump = (id: string) => degree.set(id, (degree.get(id) ?? 0) + 1);

    const hideSingletons = people.length - demoIds.size >= SINGLETON_TOPIC_LIMIT;
    for (const [key, t] of topics) {
      if (hideSingletons && t.people.length < 2) continue;
      const id = topicNodeId(key);
      nodes.push(node(id, { type: "topic", label: t.label, kind: t.kind, count: t.people.length }));
      for (const pid of t.people) {
        links.push({ source: pid, target: id, kind: t.kind, demo: demoIds.has(pid) });
        bump(pid);
      }
    }

    const seen = new Set<string>();
    for (const c of connections) {
      if (!ids.has(c.source) || !ids.has(c.target)) continue;
      const key = [c.source, c.target].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ source: c.source, target: c.target, kind: "met", demo: demoIds.has(c.source) || demoIds.has(c.target) });
      bump(c.source);
      bump(c.target);
    }

    for (const p of people) nodes.push(node(p.id, { type: "person", label: p.name, count: degree.get(p.id) ?? 0, demo: p.demo }));
    return { nodes, links };
  }, [people, connections, nodeCache]);

  // Spread the room out so labels have space; the defaults pack 20+ people into a knot.
  useEffect(() => {
    const g = fg.current;
    if (!g) return;
    g.d3Force("charge")?.strength?.(-140);
    g.d3Force("link")?.distance?.(45);
    g.d3ReheatSimulation();
  }, [data]);

  return (
    <div ref={wrap} className="absolute inset-0">
      <ForceGraph2D
        width={size.w}
        height={size.h}
        ref={fg}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        cooldownTicks={150}
        onEngineStop={() => fg.current?.zoomToFit(600, Math.min(size.w, size.h) * 0.12)}
        linkColor={(l) => {
          const { kind: k, demo } = l as GLink;
          if (k === "met") return demo ? `${MET_COLOR}80` : MET_COLOR;
          return `${KIND_COLOR[k]}${demo ? "40" : "70"}`;
        }}
        linkLineDash={(l) => ((l as GLink).demo ? [3, 3] : null)}
        linkWidth={(l) => ((l as GLink).kind === "met" ? 2.5 : 1)}
        linkDirectionalParticles={(l) => ((l as GLink).kind === "met" && !(l as GLink).demo ? 2 : 0)}
        linkDirectionalParticleWidth={2}
        linkDirectionalParticleColor={() => MET_COLOR}
        onNodeClick={(n) => onSelect((n as GNode).id)}
        onBackgroundClick={() => onSelect(null)}
        nodeLabel={() => ""}
        nodeCanvasObject={(node, ctx, scale) => {
          // Solid shapes: circle = person, triangle = topic, square = demo profile.
          const n = node as GNode;
          const isMe = n.id === meId;
          const isSel = n.id === selectedId;
          const x = n.x!;
          const y = n.y!;

          let r: number;
          let fill: string;
          ctx.beginPath();
          if (n.type === "topic") {
            r = 5 + Math.min(n.count, 10) * 1.1; // circumradius
            fill = KIND_COLOR[n.kind!];
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r * 0.866, y + r * 0.5);
            ctx.lineTo(x - r * 0.866, y + r * 0.5);
            ctx.closePath();
          } else if (n.demo) {
            r = 5 + Math.min(n.count, 12) * 0.3; // half side
            fill = DP.comment;
            ctx.rect(x - r, y - r, r * 2, r * 2);
          } else {
            r = 6 + Math.min(n.count, 12) * 0.4;
            fill = isMe ? ME_COLOR : PERSON_COLOR;
            ctx.arc(x, y, r, 0, 2 * Math.PI);
          }
          ctx.fillStyle = fill;
          ctx.fill();
          if (isSel || isMe) {
            ctx.lineWidth = 2.5 / scale;
            ctx.strokeStyle = DP.fg;
            ctx.stroke();
          }

          const fs = Math.max((n.type === "topic" && n.count < 2 ? 10 : 12) / scale, 3);
          ctx.font = `600 ${fs}px var(--font-geist-sans), sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillStyle = n.type === "topic" ? fill : n.demo ? DP.comment : DP.fg;
          const label = isMe ? `${n.label} (you)` : n.demo ? `${n.label} · demo` : n.label;
          ctx.fillText(label, x, y + r + 2);
        }}
        nodePointerAreaPaint={(node, color, ctx) => {
          const n = node as GNode;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(n.x!, n.y!, 12, 0, 2 * Math.PI);
          ctx.fill();
        }}
      />
    </div>
  );
}
