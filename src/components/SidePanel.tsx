"use client";

import { useEffect, useRef } from "react";

/**
 * The event page's panel. On a laptop it is a column beside the graph. On a phone it is a bottom sheet over a
 * full-screen graph: collapsed it shows only `peek` (one line and an action), open it shows `children`.
 * Tap the handle or swipe it up/down to open or close; Escape closes.
 */
export default function SidePanel({
  open,
  onOpenChange,
  peek,
  label,
  contentKey,
  short,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peek: React.ReactNode;
  label: string;
  /** Changes when the panel shows something new, so it scrolls back to the top. */
  contentKey: string;
  /** Keep the open sheet to about half the screen (a profile card), so the graph stays visible above it. */
  short?: boolean;
  children: React.ReactNode;
}) {
  const startY = useRef<number | null>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpenChange(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Each new card starts at its top.
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [contentKey]);

  return (
    <aside
      aria-label={label}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl border-t border-dp-purple/30 bg-dp-bg shadow-[0_-12px_40px_color-mix(in_srgb,var(--dp-comment)_30%,transparent)] transition-[max-height] duration-300 ease-out md:static md:z-auto md:max-h-none md:w-[400px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:border-dp-comment/30 md:shadow-none ${
        open ? (short ? "max-h-[58dvh]" : "max-h-[88dvh]") : "max-h-40"
      }`}
    >
      <div
        className="shrink-0 touch-none select-none px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden"
        onPointerDown={(e) => (startY.current = e.clientY)}
        onPointerUp={(e) => {
          if (startY.current === null) return;
          const dy = e.clientY - startY.current;
          startY.current = null;
          if (dy < -30) onOpenChange(true);
          else if (dy > 30) onOpenChange(false);
        }}
      >
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-label={open ? "Collapse panel" : "Expand panel"}
          className="mx-auto mb-2 block h-5 w-16"
        >
          <span className="mx-auto block h-1.5 w-10 rounded-full bg-dp-comment/50" />
        </button>
        {!open && peek}
      </div>
      <div ref={body} className={`relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 md:block md:pt-5 ${open ? "" : "hidden"}`}>
        {children}
      </div>
    </aside>
  );
}
