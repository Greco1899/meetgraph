"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY, type Theme } from "./theme-script";

// Light or dark. The page follows the device until someone taps the toggle; that choice is kept in localStorage.
// THEME_SCRIPT (theme-script.ts) runs before first paint and sets <html data-theme>, so there is no flash.

const read = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  // Follow the device while nobody has chosen.
  const media = matchMedia("(prefers-color-scheme: light)");
  const onSystem = () => {
    if (!localStorage.getItem(THEME_KEY)) document.documentElement.dataset.theme = media.matches ? "light" : "dark";
  };
  media.addEventListener("change", onSystem);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onSystem);
  };
}

/** The theme in use. The server and the first client render assume dark, then this settles on the real one. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "dark");
}

export function setTheme(theme: Theme) {
  localStorage.setItem(THEME_KEY, theme);
  document.documentElement.dataset.theme = theme;
}
