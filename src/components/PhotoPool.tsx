"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { PHOTO_COLUMNS, photoUrl, sharePhoto, type Photo } from "@/lib/photos";
import PhotoViewer from "./PhotoViewer";

const PAGE = 48;
const ME_KEY = "meetgraph:me";
const noop = () => () => {};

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
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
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

  async function share(files: File[]) {
    if (!files.length) return;
    setUploading(true);
    let shared = 0;
    const failed: string[] = [];
    for (const [i, file] of files.entries()) {
      setMessage(files.length > 1 ? `Sharing ${i + 1} of ${files.length}…` : "Sharing…");
      try {
        const row = await sharePhoto(file, meId);
        setPhotos((prev) => merge(prev, [row]));
        shared++;
      } catch {
        failed.push(file.name);
      }
    }
    const result = shared === 1 ? "Shared 1 photo." : `Shared ${shared} photos.`;
    setMessage(
      failed.length
        ? `${result} Couldn’t share ${failed.join(", ")}. Try a JPEG or PNG, or check your connection.`
        : result,
    );
    setUploading(false);
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-12">
      <Link href="/" className="text-sm text-dp-cyan">← MeetGraph</Link>
      <header className="my-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">Event photos</h1>
          <p className="mt-3 text-dp-fg/80">
            Add your view of the event. Anyone with the link can browse and contribute.
            {!loading && !loadError && photos.length > 0 && (
              <span className="text-dp-comment"> · {photos.length}{more ? "+" : ""} {photos.length === 1 ? "photo" : "photos"}</span>
            )}
          </p>
        </div>
        <div>
          <button
            disabled={uploading}
            onClick={() => picker.current?.click()}
            className="rounded-lg bg-dp-purple px-5 py-3 font-semibold text-dp-bg disabled:opacity-60"
          >
            {uploading ? "Sharing…" : "Share photos"}
          </button>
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
          <p className="mt-2 text-xs text-dp-fg/70">Straight from your camera roll · resized before upload</p>
        </div>
      </header>

      <p role="status" className="mb-4 min-h-6 text-dp-cyan">{message}</p>

      {loadError ? (
        <p role="alert">
          Couldn’t load the album.{" "}
          <button className="underline" onClick={() => { setLoading(true); setRetry((n) => n + 1); }}>Try again</button>
        </p>
      ) : loading ? (
        <p>Loading photos…</p>
      ) : (
        !photos.length && (
          <p className="rounded-xl border border-dashed border-dp-comment py-16 text-center">
            The album is empty. Share the first photo.
          </p>
        )
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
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
              src={photoUrl(photo.path)}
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
