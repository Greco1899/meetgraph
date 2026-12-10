import type { TopicKind } from "@/lib/topics";

// Dracula PRO (Base). Keep in sync with the tokens in globals.css.
export const DP = {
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

export const KIND_COLOR: Record<TopicKind, string> = {
  from: DP.red,
  works: DP.orange,
  uses: DP.pink,
  into: DP.green,
  building: DP.cyan,
};

export const PERSON_COLOR = DP.purple;
export const ME_COLOR = DP.yellow;
export const MET_COLOR = DP.yellow;
