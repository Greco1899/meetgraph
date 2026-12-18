"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import type { Connection, Participant } from "@/lib/supabase";
import { topicNodeId, type Topic, type TopicKind } from "@/lib/topics";
import { usePalette } from "./colors";
import { fallbackKind, type Kinds } from "./kinds";
import { tracePath } from "./shapes";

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
  /** Radius drawn last frame, in graph units; labels and hit areas use it. */
  r?: number;
};
type GLink = { source: string; target: string; kind: "met" | TopicKind; demo?: boolean; faint?: boolean };

// Canvas can't read CSS variables, so resolve the Geist family name once from the page.
let fontFamily: string | null = null;
const family = () =>
  (fontFamily ??= `${getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim() || "system-ui"}, sans-serif`);

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

export default function Graph({
  people,
  topicsById,
  kinds,
  connections,
  meId,
  selectedId,
  onSelect,
  zoomable = true,
}: {
  people: Participant[];
  /** participantTopics() for each person, computed once by the parent. */
  topicsById: Map<string, Topic[]>;
  kinds: Kinds;
  connections: Connection[];
  meId: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Wheel/pinch zoom and pan. Off where the graph sits inside a scrolling page, so it can't trap the scroll. */
  zoomable?: boolean;
}) {
  const P = usePalette();
  const PERSON_COLOR = P.purple;
  const MET_COLOR = P.yellow;
  const fallback = fallbackKind(P);
  const style = (kind?: TopicKind) => (kind && kinds[kind]) || fallback;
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
      for (const t of topicsById.get(p.id) ?? []) {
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
      const single = t.people.length < 2;
      if (hideSingletons && single) continue;
      const id = topicNodeId(key);
      nodes.push(node(id, { type: "topic", label: t.label, kind: t.kind, count: t.people.length }));
      for (const pid of t.people) {
        links.push({ source: pid, target: id, kind: t.kind, demo: demoIds.has(pid), faint: single });
        if (!single) bump(pid);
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
  }, [people, topicsById, connections, nodeCache]);

  // Spread the room out so labels have space; the defaults pack 20+ people into a knot.
  useEffect(() => {
    const g = fg.current;
    if (!g) return;
    g.d3Force("charge")?.strength?.(-140);
    g.d3Force("link")?.distance?.(45);
    g.d3ReheatSimulation();
  }, [data]);

  // Screen-size step: phone 1, laptop 1.2, venue big screen 1.6. Labels and minimum node sizes scale with it.
  const k = size.w >= 1600 ? 1.6 : size.w >= 900 ? 1.2 : 1;
  const touch = size.w < 768;

  // Node radius in graph units, never smaller than a legible size on screen.
  const radius = (n: GNode, scale: number) => {
    if (n.type === "topic") {
      if (n.count < 2) return Math.max(2.5, (3 * k) / scale);
      return Math.max(4 + 2.2 * Math.sqrt(n.count), (6 * k) / scale);
    }
    return Math.max(6 + Math.min(n.count, 12) * 0.4, (7 * k) / scale);
  };

  // Labels are drawn after every node, people first, skipping any topic label that would collide.
  const drawLabels = (ctx: CanvasRenderingContext2D, scale: number) => {
    const placed: Box[] = [];
    const rank = (n: GNode) =>
      n.id === meId ? 0 : n.id === selectedId ? 1 : n.type === "person" ? (n.demo ? 3 : 2) : 4;
    const labelled = data.nodes
      .filter((n) => n.x !== undefined && (n.type === "person" || n.count >= 2 || n.id === selectedId))
      .sort((a, b) => rank(a) - rank(b) || b.count - a.count);

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    for (const n of labelled) {
      const isMe = n.id === meId;
      const person = n.type === "person";
      const px = (isMe ? 15.5 : person ? 13 : 11) * k;
      const fs = px / scale;
      const text = isMe ? "You" : person ? (n.demo ? `${n.label} · demo` : n.label) : n.count >= 3 ? `${n.label} ${n.count}` : n.label;
      ctx.font = `${person ? 600 : 500} ${fs}px ${family()}`;
      const w = ctx.measureText(text).width;
      const top = n.y! + (n.r ?? 6) + 3 / scale;
      const box = { x0: n.x! - w / 2 - 2 / scale, y0: top, x1: n.x! + w / 2 + 2 / scale, y1: top + fs * 1.15 };
      if (rank(n) > 1 && placed.some((b) => overlaps(b, box))) continue;
      placed.push(box);

      ctx.lineWidth = 3.5 / scale;
      ctx.strokeStyle = P.bg;
      ctx.strokeText(text, n.x!, top);
      ctx.globalAlpha = n.demo ? 0.7 : 1;
      ctx.fillStyle = isMe ? MET_COLOR : person ? P.fg : style(n.kind).color;
      ctx.fillText(text, n.x!, top);
      ctx.globalAlpha = 1;
    }
  };

  return (
    <div ref={wrap} className="absolute inset-0">
      <ForceGraph2D
        width={size.w}
        height={size.h}
        ref={fg}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        cooldownTicks={150}
        enableZoomInteraction={zoomable}
        enablePanInteraction={zoomable}
        onEngineStop={() => fg.current?.zoomToFit(600, Math.min(size.w, size.h) * 0.12)}
        linkColor={(l) => {
          const { kind, demo, faint } = l as GLink;
          if (kind === "met") return demo ? `${MET_COLOR}80` : MET_COLOR;
          return `${style(kind).color}${faint ? "1A" : demo ? "33" : "4D"}`;
        }}
        linkLineDash={(l) => {
          const { kind, demo } = l as GLink;
          return demo ? (kind === "met" ? [4, 3] : [3, 3]) : null;
        }}
        linkWidth={(l) => {
          const { kind, demo } = l as GLink;
          return kind === "met" ? (demo ? 2 : 3) * k : 1;
        }}
        linkDirectionalParticles={(l) => ((l as GLink).kind === "met" && !(l as GLink).demo ? 2 : 0)}
        linkDirectionalParticleWidth={2.5 * k}
        linkDirectionalParticleColor={() => MET_COLOR}
        onNodeClick={(node) => {
          const n = node as GNode;
          onSelect(n.id);
          // On a phone the room is small on screen, so a tap also zooms in on that spot.
          const g = fg.current;
          if (zoomable && touch && g && g.zoom() < 2.2) {
            // Land the node in the top third, clear of the phone's bottom sheet.
            g.centerAt(n.x, n.y! + (size.h * 0.22) / 2.2, 400);
            g.zoom(2.2, 400);
          }
        }}
        onBackgroundClick={() => onSelect(null)}
        nodeLabel={() => ""}
        nodeCanvasObject={(node, ctx, scale) => {
          const n = node as GNode;
          const isMe = n.id === meId;
          const isSel = n.id === selectedId;
          const x = n.x!;
          const y = n.y!;
          const r = radius(n, scale);
          n.r = r;

          if (n.type === "topic") {
            ctx.beginPath();
            tracePath(ctx, style(n.kind).shape, x, y, r);
            ctx.globalAlpha = n.count < 2 ? 0.35 : 1;
            ctx.fillStyle = style(n.kind).color;
            ctx.fill();
            ctx.globalAlpha = 1;
          } else if (n.demo) {
            // Made-up person: same circle, hollow and dashed, so it reads as a person who isn't real.
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 2 * Math.PI);
            ctx.fillStyle = P.bg;
            ctx.fill();
            ctx.setLineDash([3 / scale, 2 / scale]);
            ctx.lineWidth = 1.5 / scale;
            ctx.strokeStyle = PERSON_COLOR;
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            if (isMe) {
              ctx.beginPath();
              ctx.arc(x, y, r + 7 / scale, 0, 2 * Math.PI);
              ctx.fillStyle = `${MET_COLOR}40`;
              ctx.fill();
            }
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 2 * Math.PI);
            ctx.fillStyle = PERSON_COLOR;
            ctx.fill();
            if (isMe) {
              ctx.lineWidth = 3 / scale;
              ctx.strokeStyle = MET_COLOR;
              ctx.stroke();
            }
          }

          if (isSel) {
            ctx.beginPath();
            if (n.type === "topic") tracePath(ctx, style(n.kind).shape, x, y, r + 4 / scale);
            else ctx.arc(x, y, r + 4 / scale, 0, 2 * Math.PI);
            ctx.lineWidth = 2 / scale;
            ctx.strokeStyle = P.fg;
            ctx.stroke();
          }
        }}
        onRenderFramePost={drawLabels}
        nodePointerAreaPaint={(node, color, ctx, scale) => {
          // At least a 44px tap target on screen, however far the graph is zoomed out.
          const n = node as GNode;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(n.x!, n.y!, Math.max(n.r ?? 8, 22 / scale), 0, 2 * Math.PI);
          ctx.fill();
        }}
      />
    </div>
  );
}
