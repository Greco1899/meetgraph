"use client";

import { QRCodeCanvas } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { eventPath } from "@/lib/links";
import { DP } from "./colors";

const noop = () => () => {};

// "Scan to join" code for the big screen. Points at this event on whatever host is serving the page.
// Drawn on a canvas with its own light quiet zone: browser dark modes and dark-reader
// extensions repaint light CSS backgrounds (which made the code unscannable) but leave canvases alone.
export default function JoinQR({ slug, eventName, alwaysShow }: { slug: string; eventName: string; alwaysShow?: boolean }) {
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => null);
  const url = origin && origin + eventPath(slug);
  const [big, setBig] = useState(false);

  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big]);

  if (!url) return null;
  const host = url.replace(/^https?:\/\//, "");

  return (
    <>
      <button
        onClick={() => setBig(true)}
        className={alwaysShow ? "flex flex-col items-center gap-1.5 self-start rounded-xl bg-dp-selection p-3 transition hover:ring-2 hover:ring-dp-purple" : "absolute bottom-4 right-4 z-10 hidden flex-col items-center gap-1.5 rounded-xl bg-dp-selection p-3 transition hover:ring-2 hover:ring-dp-purple md:flex"}
        aria-label="Show join QR code full screen"
      >
        <QRCodeCanvas value={url} size={128} marginSize={2} bgColor={DP.fg} fgColor={DP.bg} className="rounded-md" />
        <span className="text-xs font-medium text-dp-fg">Scan to join</span>
      </button>

      {big && (
        <div
          role="dialog"
          aria-label="Scan to join"
          onClick={() => setBig(false)}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-6 bg-dp-bg/95 p-8"
        >
          <h2 className="text-center text-4xl font-semibold text-dp-purple md:text-6xl">Scan to join {eventName}</h2>
          <QRCodeCanvas
            value={url}
            size={480}
            marginSize={3}
            bgColor={DP.fg}
            fgColor={DP.bg}
            className="aspect-square h-auto max-h-[60vh] w-auto max-w-[80vw] rounded-2xl"
          />
          <p className="break-all text-center text-2xl text-dp-fg md:text-3xl">{host}</p>
          <p className="text-sm text-dp-comment">Click anywhere or press Esc to close</p>
        </div>
      )}
    </>
  );
}
