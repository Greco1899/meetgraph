const PALETTE = ["#f472b6", "#a78bfa", "#34d399", "#fbbf24", "#60a5fa", "#fb7185", "#2dd4bf", "#c084fc"];

export function colorFor(interest: string | undefined) {
  if (!interest) return "#94a3b8";
  let h = 0;
  for (const c of interest.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
