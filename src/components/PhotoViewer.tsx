"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { photoUrl, type Photo } from "@/lib/photos";

type Props = {
  photos: Photo[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
};

/** Full-screen viewer: arrow keys or swipe to move, Esc or the backdrop to close. */
export default function PhotoViewer({ photos, index, onIndex, onClose }: Props) {
  const photo = photos[index];
  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;
  const touchX = useRef<number | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && hasPrev) onIndex(index - 1);
      else if (e.key === "ArrowRight" && hasNext) onIndex(index + 1);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [index, hasPrev, hasNext, onIndex, onClose]);

  const url = photoUrl(photo.path);
  const when = new Date(photo.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const navButton = "absolute top-1/2 -translate-y-1/2 rounded-full bg-dp-bg/70 px-4 py-3 text-2xl text-dp-fg hover:bg-dp-selection";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Event photo"
      className="fixed inset-0 z-50 flex flex-col bg-dp-bg/95"
      onClick={onClose}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (dx > 50 && hasPrev) onIndex(index - 1);
        else if (dx < -50 && hasNext) onIndex(index + 1);
      }}
    >
      <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm" onClick={(e) => e.stopPropagation()}>
        <p className="text-dp-fg/80">
          {photo.participants?.name ? <span className="text-dp-fg">{photo.participants.name}</span> : "Someone"} · {when}
          <span className="text-dp-comment"> · {index + 1} of {photos.length}</span>
        </p>
        <div className="flex items-center gap-4">
          <a href={url} target="_blank" rel="noreferrer" className="text-dp-cyan underline">Open original</a>
          <button ref={closeButton} onClick={onClose} aria-label="Close" className="rounded px-2 text-2xl leading-none text-dp-fg">×</button>
        </div>
      </div>
      <div className="relative flex-1">
        <Image unoptimized fill sizes="100vw" src={url} alt={photo.caption ?? "Event photo"} className="object-contain" />
        {hasPrev && (
          <button aria-label="Previous photo" className={`${navButton} left-3`} onClick={(e) => { e.stopPropagation(); onIndex(index - 1); }}>‹</button>
        )}
        {hasNext && (
          <button aria-label="Next photo" className={`${navButton} right-3`} onClick={(e) => { e.stopPropagation(); onIndex(index + 1); }}>›</button>
        )}
      </div>
      {photo.caption && <p className="px-5 py-3 text-center text-dp-fg/90" onClick={(e) => e.stopPropagation()}>{photo.caption}</p>}
    </div>
  );
}
