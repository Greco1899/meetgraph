"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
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
  x?: number;
  y?: number;
};
type GLink = { source: string; target: string; kind: "met" | TopicKind };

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
      Object.assign(n, { label: init.label, count: init.count, kind: init.kind });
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
    const degree = new Map<string, number>();
    const bump = (id: string) => degree.set(id, (degree.get(id) ?? 0) + 1);

    const hideSingletons = people.length >= SINGLETON_TOPIC_LIMIT;
    for (const [key, t] of topics) {
      if (hideSingletons && t.people.length < 2) continue;
      const id = topicNodeId(key);
      nodes.push(node(id, { type: "topic", label: t.label, kind: t.kind, count: t.people.length }));
      for (const pid of t.people) {
        links.push({ source: pid, target: id, kind: t.kind });
        bump(pid);
      }
    }

    const seen = new Set<string>();
    for (const c of connections) {
      if (!ids.has(c.source) || !ids.has(c.target)) continue;
      const key = [c.source, c.target].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ source: c.source, target: c.target, kind: "met" });
      bump(c.source);
      bump(c.target);
    }

    for (const p of people) nodes.push(node(p.id, { type: "person", label: p.name, count: degree.get(p.id) ?? 0 }));
    return { nodes, links };
  }, [people, connections, nodeCache]);

  return (
    <div ref={wrap} className="absolute inset-0">
      <ForceGraph2D
        width={size.w}
        height={size.h}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        cooldownTicks={150}
        linkColor={(l) => {
          const k = (l as GLink).kind;
          return k === "met" ? MET_COLOR : `${KIND_COLOR[k]}40`;
        }}
        linkWidth={(l) => ((l as GLink).kind === "met" ? 2.5 : 1)}
        linkDirectionalParticles={(l) => ((l as GLink).kind === "met" ? 2 : 0)}
        linkDirectionalParticleWidth={2}
        linkDirectionalParticleColor={() => MET_COLOR}
        onNodeClick={(n) => onSelect((n as GNode).id)}
        onBackgroundClick={() => onSelect(null)}
        nodeLabel={() => ""}
        nodeCanvasObject={(node, ctx, scale) => {
          const n = node as GNode;
          const isMe = n.id === meId;
          const isSel = n.id === selectedId;
          const x = n.x!;
          const y = n.y!;

          if (n.type === "topic") {
            const color = KIND_COLOR[n.kind!];
            const r = 3 + Math.min(n.count, 10) * 1.1;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 2 * Math.PI);
            ctx.fillStyle = DP.bg;
            ctx.fill();
            ctx.lineWidth = (isSel ? 3 : 1.5) / scale;
            ctx.strokeStyle = color;
            ctx.stroke();
            const fs = Math.max((n.count > 1 ? 11 : 9) / scale, 2.5);
            ctx.font = `${n.count > 1 ? "600 " : ""}${fs}px var(--font-geist-sans), sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = color;
            ctx.fillText(n.label, x, y + r + fs * 0.8);
            return;
          }

          const r = 6 + Math.min(n.count, 12) * 0.4;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.fillStyle = isMe ? ME_COLOR : PERSON_COLOR;
          ctx.fill();
          if (isSel || isMe) {
            ctx.lineWidth = 2.5 / scale;
            ctx.strokeStyle = DP.fg;
            ctx.stroke();
          }
          const fs = Math.max(12 / scale, 3);
          ctx.font = `600 ${fs}px var(--font-geist-sans), sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillStyle = DP.fg;
          ctx.fillText(isMe ? `${n.label} (you)` : n.label, x, y + r + 2);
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
