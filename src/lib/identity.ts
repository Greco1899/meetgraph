"use client";

import { useSyncExternalStore } from "react";

// Who you are in each event, and which events you run, live in this browser's localStorage.
// There are no accounts: losing these keys means asking the organiser to remove you.

/** The event created before events existed. Its attendees' ids are under the old single key. */
export const LEGACY_SLUG = "supabase-builder-day";
const LEGACY_ME = "meetgraph:me";

const meKey = (slug: string) => `meetgraph:event:${slug}`;
const adminKey = (slug: string) => `meetgraph:admin:${slug}`;

const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function write(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  listeners.forEach((l) => l());
}

function useStored(key: string) {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(key), () => null);
}

/** You in one event: your participant id, and the secret that lets you remove yourself (null for legacy joins). */
export type Me = { id: string; key: string | null };

export function useMe(slug: string): Me | null {
  const raw = useStored(meKey(slug));
  const legacy = useStored(LEGACY_ME);
  if (raw) {
    try {
      const me = JSON.parse(raw) as Me;
      if (me?.id) return me;
    } catch {}
  }
  return slug === LEGACY_SLUG && legacy ? { id: legacy, key: null } : null;
}

export function saveMe(slug: string, me: Me | null) {
  write(meKey(slug), me && JSON.stringify(me));
  if (slug === LEGACY_SLUG && !me) write(LEGACY_ME, null);
}

export const useAdminKey = (slug: string) => useStored(adminKey(slug));
export const saveAdminKey = (slug: string, key: string | null) => write(adminKey(slug), key);

/** A secret for the join_event / leave_event pair: 32 random bytes as hex. */
export function newSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
