import type { Question } from "@/lib/questions";
import { DP } from "./colors";
import type { Shape } from "./shapes";

// Each topic question gets its own colour and shape, in question order, so the graph and legend
// follow whatever questions the organiser set. Yellow is kept for "you" and "met" links.
const COLORS = [DP.orange, DP.red, DP.green, DP.cyan, DP.pink];
const SHAPES: Shape[] = ["square", "pentagon", "triangle", "hexagon", "diamond"];

export type KindStyle = { label: string; color: string; shape: Shape };
export type Kinds = Record<string, KindStyle>;

export function kindStyles(questions: Question[]): Kinds {
  const kinds: Kinds = {};
  questions
    .filter((q) => q.topic)
    .forEach((q, i) => {
      // Past five, shift the colour so no two kinds share both colour and shape.
      kinds[q.id] = { label: q.label, shape: SHAPES[i % 5], color: COLORS[(i + Math.floor(i / 5)) % 5] };
    });
  return kinds;
}

export const FALLBACK_KIND: KindStyle = { label: "", color: DP.comment, shape: "circle" };
