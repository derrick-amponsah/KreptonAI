"use client";
import type { ReactElement } from "react";
import { THEME_OPTIONS, useTheme, type ThemePref } from "@/lib/theme";

const ICONS: Record<ThemePref, ReactElement> = {
  light: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  dark: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  ),
  system: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" />
    </svg>
  ),
};

/** Light / Dark / System switch. `compact` is the icon-only version used in the account menu. */
export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { pref, setPref } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className={`theme-picker${compact ? " theme-picker--compact" : ""}`}>
      {THEME_OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={pref === o.value} title={o.hint}
          aria-label={compact ? `${o.label} theme` : undefined}
          onMouseDown={(e) => e.preventDefault() /* keep menus that close on blur open */}
          onClick={() => setPref(o.value)}>
          {ICONS[o.value]}
          {!compact && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}
