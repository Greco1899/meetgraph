"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { DP } from "./colors";

const noop = () => () => {};

// "Scan to join" code for the big screen. Points at whatever host is serving the page.
export default function JoinQR() {
  const url = useSyncExternalStore(noop, () => window.location.origin, () => null);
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
        className="absolute bottom-4 right-4 z-10 hidden flex-col items-center gap-1.5 rounded-xl bg-dp-selection p-3 transition hover:ring-2 hover:ring-dp-purple md:flex"
        aria-label="Show join QR code full screen"
      >
        <div className="rounded-md bg-dp-fg p-2">
          <QRCodeSVG value={url} size={112} bgColor={DP.fg} fgColor={DP.bg} />
        </div>
        <span className="text-xs font-medium text-dp-fg">Scan to join</span>
      </button>

      {big && (
        <div
          role="dialog"
          aria-label="Scan to join"
          onClick={() => setBig(false)}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-6 bg-dp-bg/95 p-8"
        >
          <h2 className="text-4xl font-semibold text-dp-purple md:text-6xl">Scan to join MeetGraph</h2>
          <div className="rounded-2xl bg-dp-fg p-6">
            <QRCodeSVG value={url} size={420} bgColor={DP.fg} fgColor={DP.bg} className="h-auto max-h-[60vh] w-auto max-w-[80vw]" />
          </div>
          <p className="text-2xl text-dp-fg md:text-3xl">{host}</p>
          <p className="text-sm text-dp-comment">Click anywhere or press Esc to close</p>
        </div>
      )}
    </>
  );
}
