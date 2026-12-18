"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { saveAdminKey } from "@/lib/identity";
import { adminPath, eventPath, SLUG_RE, slugify } from "@/lib/links";
import { limitMessage, supabase } from "@/lib/supabase";
import CopyLink from "./CopyLink";

const noop = () => () => {};

/** Name an event, get its links. The organiser link is shown once and remembered on this device. */
export default function CreateEvent() {
  const [name, setName] = useState("");
  const [slugEdit, setSlugEdit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<{ slug: string; key: string; name: string } | null>(null);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");

  const slug = slugEdit ?? slugify(name);
  const slugOk = SLUG_RE.test(slug);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slugOk) return;
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase
      .rpc("create_event", { p_name: name.trim(), p_slug: slug })
      .single<{ slug: string; admin_key: string }>();
    setBusy(false);
    if (error?.code === "23505") return setErr("That link is taken. Change the end of it below.");
    if (error || !data) return setErr(limitMessage(error) ?? "Couldn’t create the event. Check your connection and try again.");
    saveAdminKey(data.slug, data.admin_key);
    setMade({ slug: data.slug, key: data.admin_key, name: name.trim() });
  };

  if (made)
    return (
      <div className="space-y-5 rounded-2xl border border-dp-green/50 bg-dp-selection/40 p-5 md:p-6">
        <div>
          <p className="text-sm font-medium text-dp-green">Your event is live</p>
          <h3 className="text-2xl font-semibold">{made.name}</h3>
        </div>
        <CopyLink label="Attendee link: share this, or show its QR code" url={origin + eventPath(made.slug)} />
        <CopyLink label="Organiser link: save it now. It’s the only way to manage the event from another device." url={origin + adminPath(made.slug, made.key)} secret />
        <div className="flex flex-wrap gap-3">
          <Link href={eventPath(made.slug)} className="flex h-12 items-center rounded-lg bg-dp-purple px-5 font-semibold text-dp-bg">
            Open the graph
          </Link>
          <Link href={adminPath(made.slug)} className="flex h-12 items-center rounded-lg border border-dp-comment/40 px-5 hover:border-dp-purple">
            Organiser page
          </Link>
        </div>
      </div>
    );

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-dp-selection bg-dp-selection/40 p-5 md:p-6">
      <label className="block space-y-2">
        <span className="font-medium">Event name</span>
        <input
          className="input"
          value={name}
          maxLength={80}
          placeholder="e.g. Design Meetup, March"
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>
      <label className="block space-y-2">
        <span className="text-sm text-dp-comment">Link</span>
        <div className="flex items-center gap-1 text-sm">
          <span className="shrink-0 text-dp-comment">{origin.replace(/^https?:\/\//, "")}/e/</span>
          <input
            className="input min-w-0 flex-1 font-mono text-sm"
            value={slug}
            maxLength={48}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => setSlugEdit(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
          />
        </div>
        {slug && !slugOk && <span className="block text-xs text-dp-orange">3–48 letters, numbers or dashes, not starting or ending with a dash.</span>}
      </label>
      {err && <p className="text-sm text-dp-red">{err}</p>}
      <button disabled={busy || !name.trim() || !slugOk} className="h-12 w-full rounded-lg bg-dp-purple font-semibold text-dp-bg disabled:opacity-50">
        {busy ? "Creating…" : "Create event"}
      </button>
      <p className="text-xs text-dp-comment">Free, no sign-up. Anyone with the event link can join and see the graph. The event and everyone’s answers are deleted automatically after 7 days.</p>
    </form>
  );
}
