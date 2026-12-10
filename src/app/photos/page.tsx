"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

const album = supabase.storage.from("event-photos");
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export default function Photos() {
  const [names, setNames] = useState<string[]>([]);
  const [limit, setLimit] = useState(36);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await album.list("", {
          limit: limit + 1, sortBy: { column: "created_at", order: "desc" },
        });
        if (error) throw error;
        if (active) {
          setNames(data.slice(0, limit).map(photo => photo.name));
          setMore(data.length > limit);
          setLoadError(false);
        }
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    const timer = window.setInterval(load, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [limit, revision]);

  async function share(files: File[]) {
    if (!files.length) return;
    setUploading(true);
    let shared = 0;
    const failed: string[] = [];
    for (const file of files) {
      const extension = extensions[file.type];
      if (!extension || !file.size || file.size > 6 * 1024 * 1024) {
        failed.push(file.name);
        continue;
      }
      setMessage(`Sharing ${file.name}…`);
      try {
        const { error } = await album.upload(`${crypto.randomUUID()}.${extension}`, file);
        if (error) throw error;
        shared++;
      } catch {
        failed.push(file.name);
      }
    }
    const result = `Shared ${shared} of ${files.length}.`;
    setMessage(failed.length ? `${result} Couldn’t upload ${failed.join(", ")}. Check the format, size and connection, then try again.` : result);
    setUploading(false);
    setRevision(value => value + 1);
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-12">
      <Link href="/" className="text-sm text-dp-cyan">← MeetGraph</Link>
      <header className="my-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">Event photos</h1>
          <p className="mt-3 text-dp-fg/80">Add your view of the event. Anyone with the link can browse and contribute.</p>
        </div>
        <div>
          <button disabled={uploading} onClick={() => picker.current?.click()} className="rounded-lg bg-dp-purple px-5 py-3 font-semibold text-dp-bg disabled:opacity-60">
            {uploading ? "Sharing…" : "Share photos"}
          </button>
          <input hidden ref={picker} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            void share(files);
          }} />
          <p className="mt-2 text-xs text-dp-fg/70">JPEG, PNG or WebP · Up to 6 MB each</p>
        </div>
      </header>
      <p role="status" className="mb-4 text-dp-cyan">{message}</p>
      {loadError ? <p role="alert">Couldn’t load the album. <button className="underline" onClick={() => setRevision(value => value + 1)}>Try again</button></p>
        : loading ? <p>Loading photos…</p>
        : !names.length && <p className="rounded-xl border border-dashed border-dp-comment py-16 text-center">The album is empty. Share the first photo.</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {names.map((name, index) => {
          const url = album.getPublicUrl(name).data.publicUrl;
          return <a key={name} href={url} target="_blank" rel="noreferrer" className="relative aspect-square overflow-hidden rounded-lg bg-dp-selection">
            <Image unoptimized fill src={url} alt={`Open event photo ${index + 1} at full size`} className="object-cover" />
          </a>;
        })}
      </div>
      {more && <button className="mt-6 rounded-lg border border-dp-purple px-4 py-2" onClick={() => setLimit(value => value + 36)}>Show more photos</button>}
    </main>
  );
}
