"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { PHOTO_COLUMNS, ShareError, sharePhoto, thumbUrl, type Photo } from "@/lib/photos";
import PhotoViewer from "./PhotoViewer";

const PAGE = 48;
const ME_KEY = "meetgraph:me";
const noop = () => () => {};

/** After this long, a photo still sending is probably on a weak signal: say so. */
const SLOW_MS = 15_000;

/** A picked file on its way into the pool, shown as a tile straight away. */
type Pending = {
  key: string;
  file: File;
  preview: string;
  status: "waiting" | "sending" | "slow" | "failed";
  reason?: "decode" | "network";
};

const newestFirst = (a: Photo, b: Photo) => b.created_at.localeCompare(a.created_at);
/** Merge rows by id: an optimistic insert and its Realtime echo both arrive. */
const merge = (prev: Photo[], rows: Photo[]) => {
  const seen = new Set(prev.map((p) => p.id));
  const fresh = rows.filter((r) => !seen.has(r.id));
  return fresh.length ? [...prev, ...fresh].sort(newestFirst) : prev;
};

export default function PhotoPool() {
  const meId = useSyncExternalStore(noop, () => localStorage.getItem(ME_KEY), () => null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [more, setMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState<Pending[]>([]);
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [myName, setMyName] = useState<string | null | undefined>(undefined);
  const stopped = useRef(false);
  const noticeTimer = useRef<number | undefined>(undefined);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ? photos.findIndex((p) => p.id === openId) : -1;
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from("photos")
      .select(PHOTO_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(PAGE + 1)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setLoadError(true);
        else {
          setLoadError(false);
          setPhotos((prev) => merge(prev, (data as Photo[]).slice(0, PAGE)));
          setMore(data.length > PAGE);
        }
        setLoading(false);
      });

    const channel = supabase
      .channel("photos")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "photos" }, async ({ new: row }) => {
        // The Realtime row has no joined name, so fetch it once with the sharer embedded.
        const { data } = await supabase.from("photos").select(PHOTO_COLUMNS).eq("id", row.id).single<Photo>();
        if (active) setPhotos((prev) => merge(prev, [data ?? (row as Photo)]));
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [retry]);

  // Who shares get credited to, for the line beside the button. A stale id shares anonymously.
  useEffect(() => {
    if (!meId) return;
    let active = true;
    supabase
      .from("participants")
      .select("name")
      .eq("id", meId)
      .maybeSingle<{ name: string }>()
      .then(({ data }) => active && setMyName(data?.name ?? null));
    return () => {
      active = false;
    };
  }, [meId]);
  const credit = meId ? myName : null;

  // Leaving mid-upload would silently drop the rest of the batch.
  const busy = pending.some((p) => p.status !== "failed");
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  async function loadMore() {
    const oldest = photos.at(-1);
    if (!oldest) return;
    const { data } = await supabase
      .from("photos")
      .select(PHOTO_COLUMNS)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE + 1);
    if (!data) return;
    setPhotos((prev) => merge(prev, (data as Photo[]).slice(0, PAGE)));
    setMore(data.length > PAGE);
  }

  const patch = (key: string, change: Partial<Pending>) =>
    setPending((prev) => prev.map((p) => (p.key === key ? { ...p, ...change } : p)));
  const drop = (key: string) =>
    setPending((prev) => {
      const gone = prev.find((p) => p.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((p) => p.key !== key);
    });

  function announce(text: string, ok: boolean) {
    window.clearTimeout(noticeTimer.current);
    setNotice({ text, ok });
    noticeTimer.current = window.setTimeout(() => setNotice(null), 6000);
  }

  /** Send one pending photo; its tile turns into the real photo, or into a failed tile with a way out. */
  async function send(item: Pending) {
    patch(item.key, { status: "sending", reason: undefined });
    const slow = window.setTimeout(() => patch(item.key, { status: "slow" }), SLOW_MS);
    try {
      const row = await sharePhoto(item.file, meId);
      setPhotos((prev) => merge(prev, [row]));
      drop(item.key);
      return true;
    } catch (error) {
      patch(item.key, { status: "failed", reason: error instanceof ShareError ? error.kind : "network" });
      return false;
    } finally {
      window.clearTimeout(slow);
    }
  }

  async function share(files: File[]) {
    if (!files.length) return;
    const items: Pending[] = files.map((file) => ({
      key: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
      status: "waiting",
    }));
    setPending((prev) => [...items, ...prev]);
    stopped.current = false;
    setNotice(null);
    let shared = 0;
    let failed = 0;
    let skipped = 0;
    for (const [i, item] of items.entries()) {
      if (stopped.current) {
        items.slice(i).forEach((rest) => drop(rest.key));
        skipped = items.length - i;
        break;
      }
      setProgress({ at: i + 1, of: items.length });
      if (await send(item)) shared++;
      else failed++;
    }
    setProgress(null);
    const photos = (n: number) => (n === 1 ? "1 photo" : `${n} photos`);
    if (!failed && !skipped) announce(`${photos(shared)} shared. Live for everyone now.`, true);
    else if (skipped) announce(`Stopped. ${photos(shared)} shared, ${skipped} not sent.`, !failed);
    else announce(`${photos(shared)} shared. ${failed} didn’t make it: see the marked ${failed === 1 ? "tile" : "tiles"}.`, false);
  }

  return (
    <main className="mx-auto max-w-6xl px-5 pt-8 pb-44 md:px-10 md:py-12">
      <Link href="/" className="text-sm text-dp-cyan">← MeetGraph</Link>
      <header className="my-6 flex flex-wrap items-end justify-between gap-6 md:my-10">
        <div className="max-w-xl">
          <h1 className="text-3xl font-semibold tracking-tight md:text-6xl">Event photos</h1>
          <p className="mt-3 text-dp-fg/80">
            Add your view of the event. Anyone with the link can browse and add to it, so ask before posting close-ups of people.
            {!loading && !loadError && photos.length > 0 && (
              <span className="text-dp-comment"> · {photos.length}{more ? "+" : ""} {photos.length === 1 ? "photo" : "photos"}</span>
            )}
          </p>
        </div>
        {/* On phones the share bar sits at the bottom, in thumb reach and always visible; on desktop it joins the header. */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-dp-selection bg-dp-bg px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:z-auto md:w-80 md:shrink-0 md:border-0 md:bg-transparent md:p-0">
          <p role="status" className={`mb-2 min-h-5 text-sm ${notice ? (notice.ok ? "text-dp-green" : "text-dp-orange") : "text-dp-fg/80"}`}>
            {progress ? (
              progress.of > 1 ? `Sending ${progress.at} of ${progress.of}…` : "Sending…"
            ) : notice ? (
              notice.text
            ) : credit ? (
              <>Public and permanent · shared as <span className="font-semibold text-dp-fg">{credit}</span></>
            ) : credit === null ? (
              <>Public and permanent · shared without a name. <Link href="/" className="text-dp-cyan underline underline-offset-2">Join to get credit</Link></>
            ) : (
              "Public and permanent"
            )}
          </p>
          <div className="flex gap-2">
            <button
              disabled={!!progress}
              onClick={() => picker.current?.click()}
              className="h-12 flex-1 rounded-lg bg-dp-purple px-5 font-semibold text-dp-bg disabled:opacity-60 md:flex-none"
            >
              {progress ? "Sharing…" : "Share photos"}
            </button>
            {progress && progress.of > 1 && (
              <button
                onClick={() => (stopped.current = true)}
                className="h-12 rounded-lg border border-dp-selection px-4 text-dp-fg hover:bg-dp-selection"
              >
                Stop after this one
              </button>
            )}
          </div>
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            accept="image/*"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              void share(files);
            }}
          />
        </div>
      </header>

      {loadError ? (
        <p role="alert">
          Couldn’t load the album.{" "}
          <button className="underline" onClick={() => { setLoading(true); setRetry((n) => n + 1); }}>Try again</button>
        </p>
      ) : loading ? (
        <p>Loading photos…</p>
      ) : (
        !photos.length && !pending.length && (
          <p className="rounded-xl border border-dashed border-dp-comment py-16 text-center">
            The album is empty. Share the first photo.
          </p>
        )
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {pending.map((item) => (
          <div key={item.key} className="relative aspect-square overflow-hidden rounded-lg bg-dp-selection">
            {/* A local preview of the picked file; browsers that can't show it (HEIC in Chrome) keep the plain tile. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.preview}
              alt=""
              onError={(e) => (e.currentTarget.hidden = true)}
              className={`h-full w-full object-cover ${item.status === "failed" ? "opacity-30" : "opacity-60"}`}
            />
            {item.status === "failed" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-3 text-center text-sm">
                <p className="font-semibold text-dp-orange">
                  {item.reason === "decode" ? "This browser can’t read that photo" : "Didn’t send. Weak signal?"}
                </p>
                <div className="flex gap-2">
                  {item.reason !== "decode" && (
                    <button onClick={() => void send(item)} className="h-11 rounded-lg bg-dp-purple px-4 font-semibold text-dp-bg">
                      Retry
                    </button>
                  )}
                  <button onClick={() => drop(item.key)} className="h-11 rounded-lg px-3 text-dp-fg underline underline-offset-2">
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <p className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-dp-bg/85 px-3 py-2 text-sm">
                <span aria-hidden className="size-3.5 shrink-0 rounded-full border-2 border-dp-fg/30 border-t-dp-fg motion-safe:animate-spin" />
                {item.status === "waiting" ? "Waiting…" : item.status === "slow" ? "Still sending. Weak signal?" : "Sending…"}
              </p>
            )}
          </div>
        ))}
        {photos.map((photo, index) => (
          <button
            key={photo.id}
            onClick={() => setOpenId(photo.id)}
            className="relative aspect-square overflow-hidden rounded-lg bg-dp-selection focus-visible:outline-2 focus-visible:outline-dp-purple"
          >
            <Image
              unoptimized
              fill
                            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
              src={thumbUrl(photo)}
              alt={photo.participants?.name ? `Event photo shared by ${photo.participants.name}` : `Event photo ${index + 1}`}
              className="object-cover"
            />
          </button>
        ))}
      </div>

      {more && (
        <button className="mt-6 rounded-lg border border-dp-purple px-4 py-2" onClick={() => void loadMore()}>
          Show more photos
        </button>
      )}

      {open >= 0 && (
        <PhotoViewer photos={photos} index={open} onIndex={(i) => setOpenId(photos[i].id)} onClose={() => setOpenId(null)} />
      )}
    </main>
  );
}
