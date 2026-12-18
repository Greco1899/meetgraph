// The MeetGraph mark (public/meetgraph.svg, and meetgraph-white.svg for light), drawn with the theme
// tokens so it switches with the page.
export default function Logo({ size = 28, withName = true, className = "" }: { size?: number; withName?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className}`}>
      <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden={withName} role={withName ? undefined : "img"} aria-label={withName ? undefined : "MeetGraph"} className="shrink-0">
        <circle cx="64" cy="64" r="64" className="fill-dp-bg" />
        <circle cx="64" cy="64" r="62" fill="none" strokeWidth="3" className="stroke-dp-selection" />
        <g strokeWidth="7" className="stroke-dp-purple">
          <path d="M33 89V42l31 28 31-28v47" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="33" cy="42" r="7" className="fill-dp-bg" />
          <circle cx="95" cy="42" r="7" className="fill-dp-bg" />
        </g>
        <circle cx="64" cy="70" r="10" className="fill-dp-pink" />
      </svg>
      {withName && (
        <span>
          Meet<span className="text-dp-purple">Graph</span>
        </span>
      )}
    </span>
  );
}
