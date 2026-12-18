"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** A date in the viewer's own locale and time zone. Rendered only in the browser, so it never mismatches the server HTML. */
export default function LocalDate({ iso, withTime }: { iso: string; withTime?: boolean }) {
  const text = useSyncExternalStore(
    noop,
    () =>
      new Date(iso).toLocaleString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
      }),
    () => "",
  );
  return <time dateTime={iso}>{text}</time>;
}
