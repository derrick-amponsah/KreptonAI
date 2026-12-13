"use client";
import { useCallback, useSyncExternalStore } from "react";

/**
 * Light, dark or "system" (follow the device). The choice is kept per browser in localStorage;
 * the resolved theme is written to <html data-theme="light|dark">, which globals.css keys off.
 */
import { THEME_KEY, THEME_EVENT as EVENT, type ThemePref } from "./theme-boot";
export { THEME_KEY, type ThemePref };

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch { return "system"; }
}

function subscribe(cb: () => void) {
  const m = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  m.addEventListener("change", cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); m.removeEventListener("change", cb); };
}

export function setThemePref(pref: ThemePref) {
  try { if (pref === "system") localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, pref); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT));
}

/** Current preference plus the theme actually shown ("system" resolves to light or dark). */
export function useTheme() {
  const pref = useSyncExternalStore(subscribe, readPref, () => "system" as ThemePref);
  const resolved = useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light" as const,
  );
  const set = useCallback((p: ThemePref) => setThemePref(p), []);
  return { pref, resolved, setPref: set };
}

export const THEME_OPTIONS: { value: ThemePref; label: string; hint: string }[] = [
  { value: "light", label: "Light", hint: "Always light" },
  { value: "dark", label: "Dark", hint: "Always dark" },
  { value: "system", label: "System", hint: "Match this device" },
];
