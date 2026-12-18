import { svgPath, type Shape } from "./shapes";

/** An organiser-page section: a card washed in one Dracula accent, headed by that accent's graph shape. */
export default function Panel({
  accent,
  shape,
  title,
  count,
  children,
  className = "",
}: {
  /** A dp colour name: cyan, green, purple, pink, orange, red, yellow. */
  accent: string;
  shape: Shape;
  title: string;
  count?: number | null;
  children: React.ReactNode;
  className?: string;
}) {
  const color = `var(--dp-${accent})`;
  return (
    <section className={`tinted space-y-4 rounded-2xl p-5 md:p-7 ${className}`} style={{ "--accent": color } as React.CSSProperties}>
      <h2 className="flex items-center gap-2.5 text-xl font-semibold md:text-2xl">
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden>
          <path d={svgPath(shape, 12, 12, 8)} fill={color} />
        </svg>
        {title}
        {count != null && (
          <span className="rounded-full px-2.5 py-0.5 text-sm font-medium tabular-nums" style={{ color, background: `color-mix(in srgb, ${color} 15%, transparent)` }}>
            {count}
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}
