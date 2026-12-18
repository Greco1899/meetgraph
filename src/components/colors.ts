import { useTheme } from "@/lib/theme";

// Dracula PRO: Base for dark, Alucard for light. Keep in sync with the tokens in globals.css.
// HTML should style with the dp-* Tailwind colours (they switch with the theme); these hexes are for
// the graph canvas and for colours built in code (kind colours with an alpha suffix, SVG fills).
export const BASE = {
  bg: "#22212C",
  fg: "#F8F8F2",
  comment: "#7970A9",
  selection: "#454158",
  cyan: "#80FFEA",
  green: "#8AFF80",
  orange: "#FFCA80",
  pink: "#FF80BF",
  purple: "#9580FF",
  red: "#FF9580",
  yellow: "#FFFF80",
} as const;

export const ALUCARD = {
  bg: "#F5F5F5",
  fg: "#1F1F1F",
  comment: "#635D97",
  selection: "#CFCFDE",
  cyan: "#036A96",
  green: "#14710A",
  orange: "#A34D14",
  pink: "#A3144D",
  purple: "#644AC9",
  red: "#CB3A2A",
  yellow: "#846E15",
} as const;

export type Palette = { [K in keyof typeof BASE]: string };

/** Fixed dark palette, for things that must not change with the theme (the QR code). */
export const DP: Palette = BASE;

/** The palette for the current theme. */
export function usePalette(): Palette {
  return useTheme() === "light" ? ALUCARD : BASE;
}

/** The same roles as CSS variables, for HTML: they switch with the theme without a re-render. */
export const VARS: Palette = Object.fromEntries(
  Object.keys(BASE).map((k) => [k, `var(--dp-${k})`]),
) as Palette;

/** A colour (hex or CSS variable) at some opacity, e.g. mix(kind.color, 12) for a soft wash. */
export const mix = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;
