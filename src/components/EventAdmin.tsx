"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { saveAdminKey, useAdminKey } from "@/lib/identity";
import { adminPath, eventPath } from "@/lib/links";
import { answersOf } from "@/lib/questions";
import { limitMessage, supabase, type EventInfo, type Participant } from "@/lib/supabase";
import CopyLink from "./CopyLink";
import JoinQR from "./JoinQR";
import LocalDate from "./LocalDate";
import QuestionEditor from "./QuestionEditor";

const noop = () => () => {};
const onHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/** The organiser's page: share links, set the questions, take people down. Unlocked by the admin key. */
export default function EventAdmin({ event }: { event: EventInfo }) {
  const hashKey = useSyncExternalStore(onHash, () => new URLSearchParams(window.location.hash.slice(1)).get("key"), () => null);
  const storedKey = useAdminKey(event.slug);
  const key = hashKey ?? storedKey;
  const [verdict, setVerdict] = useState<{ key: string; ok: boolean } | null>(null);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");

  useEffect(() => {
    if (!key) return;
    let active = true;
    supabase.rpc("is_event_admin", { p_slug: event.slug, p_key: key }).then(({ data, error }) => {
      if (!active) return;
      const ok = !error && data === true;
      setVerdict({ key, ok });
      // Remember a working key on this device, and take it out of the address bar.
      if (ok && hashKey) {
        saveAdminKey(event.slug, key);
        history.replaceState(null, "", window.location.pathname);
      }
    });
    return () => {
      active = false;
    };
  }, [key, hashKey, event.slug]);

  const status = !key ? "none" : verdict?.key !== key ? "checking" : verdict.ok ? "ok" : "denied";

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-5 py-8 md:px-10 md:py-12">
      <header>
        <Link href={eventPath(event.slug)} className="text-sm text-dp-cyan">
          ← {event.name}
        </Link>
        <p className="mt-6 text-xs uppercase tracking-widest text-dp-comment">Organiser</p>
        <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{event.name}</h1>
      </header>

      {status === "checking" ? (
        <p className="text-dp-comment">Checking your organiser link…</p>
      ) : status !== "ok" ? (
        <Unlock event={event} denied={status === "denied"} />
      ) : (
        <>
          <Share event={event} origin={origin} adminKey={key!} />
          <QuestionEditor event={event} adminKey={key!} />
          <Moderation event={event} adminKey={key!} />
          <DeleteEvent event={event} adminKey={key!} />
          <button
            onClick={() => saveAdminKey(event.slug, null)}
            className="text-sm text-dp-comment underline underline-offset-2 hover:text-dp-fg"
          >
            Forget the organiser link on this device
          </button>
        </>
      )}
    </main>
  );
}

function Unlock({ event, denied }: { event: EventInfo; denied: boolean }) {
  const [value, setValue] = useState("");
  return (
    <form
      className="max-w-lg space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        // Accept the whole admin link or just the key.
        const k = value.match(/key=([0-9a-f]+)/)?.[1] ?? value.trim();
        if (k) saveAdminKey(event.slug, k);
      }}
    >
      {denied && <p className="text-dp-red">That organiser link doesn’t match this event.</p>}
      <p className="text-dp-fg/80">Paste the organiser link you got when you created this event.</p>
      <input className="input" value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://…/admin#key=…" autoCapitalize="off" autoCorrect="off" />
      <button className="h-11 rounded-lg bg-dp-purple px-5 font-semibold text-dp-bg">Unlock</button>
    </form>
  );
}

function Share({ event, origin, adminKey }: { event: EventInfo; origin: string; adminKey: string }) {
  return (
    <section className="grid gap-6 md:grid-cols-[1fr_auto]">
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Share</h2>
        <CopyLink label="Attendee link: put it on slides, chat or a printed QR" url={origin + eventPath(event.slug)} />
        <CopyLink label="Organiser link: keep it private, anyone with it can remove people" url={origin + adminPath(event.slug, adminKey)} secret />
        <p className="text-sm text-dp-comment">
          On the big screen, open the attendee link on a laptop: the graph updates live and the scan-to-join code sits in the corner.
        </p>
      </div>
      <JoinQR slug={event.slug} eventName={event.name} alwaysShow />
    </section>
  );
}

function Moderation({ event, adminKey }: { event: EventInfo; adminKey: string }) {
  const [people, setPeople] = useState<Participant[] | null>(null);
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from("participants")
      .select("*")
      .eq("event_id", event.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => active && setPeople(data ?? []));
    const channel = supabase
      .channel(`admin:${event.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "participants", filter: `event_id=eq.${event.id}` }, () =>
        setReload((n) => n + 1),
      )
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [event.id, reload]);

  const remove = async (id: string) => {
    setFailed(null);
    const { data, error } = await supabase.rpc("admin_remove_participant", { p_slug: event.slug, p_key: adminKey, p_participant: id });
    if (error || !data) return setFailed(id);
    setPeople((prev) => prev?.filter((p) => p.id !== id) ?? null);
  };

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">
        People <span className="text-base font-normal text-dp-comment">{people ? people.length : ""}</span>
      </h2>
      {people === null ? (
        <p className="text-dp-comment">Loading…</p>
      ) : people.length === 0 ? (
        <p className="text-dp-comment">Nobody has joined yet.</p>
      ) : (
        <ul className="divide-y divide-dp-selection rounded-xl border border-dp-selection">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="truncate text-sm text-dp-comment">{summary(p) || "No answers"}</p>
                {failed === p.id && <p className="text-sm text-dp-red">Couldn’t remove. Try again.</p>}
              </div>
              <RemoveButton label={`Remove ${p.name}`} onConfirm={() => remove(p.id)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A one-line glimpse of someone's answers, so an organiser can spot junk. */
function summary(p: Participant) {
  return Object.values(answersOf(p))
    .map((a) => a.text ?? a.picks?.join(", "))
    .filter(Boolean)
    .join(" · ");
}

function RemoveButton({ label, onConfirm }: { label: string; onConfirm: () => Promise<void> }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  if (step === "idle")
    return (
      <button onClick={() => setStep("confirm")} aria-label={label} className="h-10 shrink-0 rounded-lg px-3 text-sm text-dp-comment hover:text-dp-red">
        Remove
      </button>
    );
  return (
    <span className="flex shrink-0 gap-1">
      <button
        disabled={step === "busy"}
        onClick={async () => {
          setStep("busy");
          await onConfirm();
          setStep("idle");
        }}
        className="h-10 rounded-lg bg-dp-red px-3 text-sm font-semibold text-dp-bg disabled:opacity-60"
      >
        {step === "busy" ? "…" : "Remove"}
      </button>
      <button onClick={() => setStep("idle")} className="h-10 rounded-lg px-2 text-sm text-dp-comment">
        Cancel
      </button>
    </span>
  );
}

/** The event deletes itself after 7 days; the organiser can do it sooner. Typing the name guards against a slip. */
function DeleteEvent({ event, adminKey }: { event: EventInfo; adminKey: string }) {
  const [typed, setTyped] = useState("");
  const [step, setStep] = useState<"idle" | "confirm" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === event.name.trim().toLowerCase();

  const remove = async () => {
    setStep("busy");
    setErr(null);
    const { data, error } = await supabase.rpc("admin_delete_event", { p_slug: event.slug, p_key: adminKey });
    if (error || !data) {
      setErr(limitMessage(error) ?? "Couldn’t delete the event. Check your connection and try again.");
      return setStep("confirm");
    }
    setStep("done");
  };

  if (step === "done")
    return (
      <section className="space-y-2 rounded-xl border border-dp-green/50 p-4">
        <p className="font-medium text-dp-green">Event deleted</p>
        <p className="text-sm text-dp-comment">The graph, everyone’s answers and the organiser link are gone. Open pages show that the event has ended.</p>
        <Link
          href="/"
          onClick={() => saveAdminKey(event.slug, null)}
          className="inline-block text-dp-cyan underline underline-offset-2"
        >
          Go to MeetGraph
        </Link>
      </section>
    );

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Delete event</h2>
      <p className="text-sm text-dp-comment">
        This event and everyone’s answers are deleted automatically on <LocalDate iso={event.expires_at} withTime />. You can delete it
        sooner.
      </p>
      {step === "idle" ? (
        <button onClick={() => setStep("confirm")} className="h-11 rounded-lg border border-dp-red/60 px-4 text-dp-red hover:bg-dp-red hover:text-dp-bg">
          Delete this event now
        </button>
      ) : (
        <div className="max-w-lg space-y-3 rounded-xl border border-dp-red/60 p-4">
          <p className="text-sm">
            This removes the graph and every attendee’s answers for good. Type <span className="font-semibold">{event.name}</span> to confirm.
          </p>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="off" autoCorrect="off" />
          {err && <p className="text-sm text-dp-red">{err}</p>}
          <div className="flex gap-2">
            <button
              disabled={!matches || step === "busy"}
              onClick={remove}
              className="h-11 rounded-lg bg-dp-red px-4 font-semibold text-dp-bg disabled:bg-dp-selection disabled:text-dp-comment"
            >
              {step === "busy" ? "Deleting…" : "Delete forever"}
            </button>
            <button onClick={() => { setStep("idle"); setTyped(""); }} className="h-11 px-3 text-dp-comment underline underline-offset-2">
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
