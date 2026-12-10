import type { TopicKind } from "@/lib/topics";

// Shape says what a node is; colour only reinforces it, so kinds stay distinct for colour-blind viewers.
// Person = circle. Each topic kind has its own polygon. Demo people are hollow, dashed circles.
export type Shape = "circle" | "square" | "diamond" | "triangle" | "hexagon" | "pentagon";

export const KIND_SHAPE: Record<TopicKind, Shape> = {
  works: "square",
  uses: "diamond",
  into: "triangle",
  building: "hexagon",
  from: "pentagon",
};

// Vertex angles (radians, 0 = up) per polygon, plus a factor that evens out visual weight against a circle.
const POLYGONS: Record<Exclude<Shape, "circle">, { angles: number[]; scale: number }> = {
  square: { angles: [45, 135, 225, 315].map(deg), scale: 1.12 },
  diamond: { angles: [0, 90, 180, 270].map(deg), scale: 1.2 },
  triangle: { angles: [0, 120, 240].map(deg), scale: 1.3 },
  hexagon: { angles: [30, 90, 150, 210, 270, 330].map(deg), scale: 1.05 },
  pentagon: { angles: [0, 72, 144, 216, 288].map(deg), scale: 1.08 },
};

function deg(d: number) {
  return (d * Math.PI) / 180;
}

/** Points of a shape centred on (x, y) with radius r; null for a circle. Triangles sit slightly low to look centred. */
export function shapePoints(shape: Shape, x: number, y: number, r: number): [number, number][] | null {
  if (shape === "circle") return null;
  const { angles, scale } = POLYGONS[shape];
  const R = r * scale;
  const dy = shape === "triangle" ? R * 0.18 : 0;
  return angles.map((a) => [x + R * Math.sin(a), y - R * Math.cos(a) + dy]);
}

/** Adds the shape's outline to the current canvas path. */
export function tracePath(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, r: number) {
  const pts = shapePoints(shape, x, y, r);
  if (!pts) {
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    return;
  }
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [px, py] of pts.slice(1)) ctx.lineTo(px, py);
  ctx.closePath();
}

/** SVG path data for the same shape, for legends drawn in HTML. */
export function svgPath(shape: Shape, x: number, y: number, r: number): string {
  const pts = shapePoints(shape, x, y, r);
  if (!pts) return `M ${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
  return `M ${pts.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join(" L ")} Z`;
}
