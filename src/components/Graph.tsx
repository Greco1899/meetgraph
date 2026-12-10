"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import type { Connection, Participant } from "@/lib/supabase";
import { colorFor } from "./colors";

type GNode = { id: string; name: string; color: string; degree: number; x?: number; y?: number };
type GLink = { source: string; target: string; kind: "met" | "shared"; weight: number };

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

  // Keep node objects stable across updates so the simulation doesn't restart from scratch.
  const nodeCache = useRef(new Map<string, GNode>());

  const data = useMemo(() => {
    const ids = new Set(people.map((p) => p.id));
    const links: GLink[] = [];
    const met = new Set<string>();
    for (const c of connections) {
      if (!ids.has(c.source) || !ids.has(c.target)) continue;
      const key = [c.source, c.target].sort().join("|");
      if (met.has(key)) continue;
      met.add(key);
      links.push({ source: c.source, target: c.target, kind: "met", weight: 1 });
    }
    for (let i = 0; i < people.length; i++) {
      const a = new Set(people[i].interests.map((s) => s.toLowerCase()));
      for (let j = i + 1; j < people.length; j++) {
        const shared = people[j].interests.filter((s) => a.has(s.toLowerCase())).length;
        const key = [people[i].id, people[j].id].sort().join("|");
        if (shared > 0 && !met.has(key)) {
          links.push({ source: people[i].id, target: people[j].id, kind: "shared", weight: shared });
        }
      }
    }
    const degree = new Map<string, number>();
    for (const l of links) {
      degree.set(l.source, (degree.get(l.source) ?? 0) + 1);
      degree.set(l.target, (degree.get(l.target) ?? 0) + 1);
    }
    const nodes = people.map((p) => {
      const n = nodeCache.current.get(p.id) ?? { id: p.id, name: p.name, color: "", degree: 0 };
      n.name = p.name;
      n.color = colorFor(p.interests[0]);
      n.degree = degree.get(p.id) ?? 0;
      nodeCache.current.set(p.id, n);
      return n;
    });
    return { nodes, links };
  }, [people, connections]);

  return (
    <div ref={wrap} className="absolute inset-0">
      <ForceGraph2D
        width={size.w}
        height={size.h}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        cooldownTicks={120}
        linkColor={(l) => ((l as GLink).kind === "met" ? "rgba(125,211,252,0.9)" : "rgba(148,163,184,0.18)")}
        linkWidth={(l) => ((l as GLink).kind === "met" ? 2.5 : Math.min(0.6 * (l as GLink).weight, 2))}
        linkLineDash={(l) => ((l as GLink).kind === "met" ? null : [2, 3])}
        linkDirectionalParticles={(l) => ((l as GLink).kind === "met" ? 2 : 0)}
        linkDirectionalParticleWidth={2}
        linkDirectionalParticleColor={() => "#7dd3fc"}
        onNodeClick={(n) => onSelect((n as GNode).id)}
        onBackgroundClick={() => onSelect(null)}
        nodeLabel={() => ""}
        nodeCanvasObject={(node, ctx, scale) => {
          const n = node as GNode;
          const r = 5 + Math.min(n.degree, 12) * 0.6;
          const isMe = n.id === meId;
          const isSel = n.id === selectedId;
          ctx.beginPath();
          ctx.arc(n.x!, n.y!, r, 0, 2 * Math.PI);
          ctx.fillStyle = n.color;
          ctx.shadowColor = n.color;
          ctx.shadowBlur = isSel || isMe ? 20 : 8;
          ctx.fill();
          ctx.shadowBlur = 0;
          if (isMe || isSel) {
            ctx.lineWidth = 2 / scale;
            ctx.strokeStyle = "#fff";
            ctx.stroke();
          }
          const fontSize = Math.max(11 / scale, 3);
          ctx.font = `${isMe ? "600 " : ""}${fontSize}px var(--font-geist-sans), sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillStyle = isMe ? "#fff" : "rgba(229,231,235,0.85)";
          ctx.fillText(isMe ? `${n.name} (you)` : n.name, n.x!, n.y! + r + 2);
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
