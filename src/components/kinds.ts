import type { Question } from "@/lib/questions";
import { BASE, type Palette } from "./colors";
import type { Shape } from "./shapes";

// Each topic question gets its own colour and shape, in question order, so the graph and legend
// follow whatever questions the organiser set. Yellow is kept for "you" and "met" links.
const SHAPES: Shape[] = ["square", "pentagon", "triangle", "hexagon", "diamond"];

export type KindStyle = { label: string; color: string; shape: Shape };
export type Kinds = Record<string, KindStyle>;

export function kindStyles(questions: Question[], palette: Palette = BASE): Kinds {
  const COLORS = [palette.orange, palette.red, palette.green, palette.cyan, palette.pink];
  const kinds: Kinds = {};
  questions
    .filter((q) => q.topic)
    .forEach((q, i) => {
      // Past five, shift the colour so no two kinds share both colour and shape.
      kinds[q.id] = { label: q.label, shape: SHAPES[i % 5], color: COLORS[(i + Math.floor(i / 5)) % 5] };
    });
  return kinds;
}

export const fallbackKind = (palette: Palette = BASE): KindStyle => ({ label: "", color: palette.comment, shape: "circle" });
export const FALLBACK_KIND = fallbackKind();
