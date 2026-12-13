"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { setThemePref } from "@/lib/theme";

export const SHORTCUTS_EVENT = "krepton:shortcuts";
export const openShortcuts = () => window.dispatchEvent(new Event(SHORTCUTS_EVENT));

/** "g" then a letter jumps to a screen, like most web apps. */
export const GO_TO: { key: string; href: string; label: string }[] = [
  { key: "h", href: "/", label: "Home" },
  { key: "o", href: "/orders", label: "Orders" },
  { key: "p", href: "/products", label: "Products" },
  { key: "c", href: "/customers", label: "Customers" },
  { key: "m", href: "/messages", label: "Messages" },
  { key: "i", href: "/messages", label: "Messages (inbox)" },
  { key: "a", href: "/analytics", label: "Analytics" },
  { key: "s", href: "/sites", label: "Sites" },
  { key: "t", href: "/team", label: "Team" },
  { key: ",", href: "/settings", label: "Settings" },
];

const OTHER: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Search sites, pages and help" },
  { keys: ["/"], label: "Search" },
  { keys: ["["], label: "Collapse or expand the sidebar" },
  { keys: ["Shift", "L"], label: "Light theme" },
  { keys: ["Shift", "D"], label: "Dark theme" },
  { keys: ["Shift", "S"], label: "Follow the device theme" },
  { keys: ["?"], label: "Show this list" },
  { keys: ["Esc"], label: "Close" },
];

function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** Global single-key shortcuts for the workspace screens, plus the "?" cheat sheet. */
export function Shortcuts({ onToggleSidebar, onSearch }: { onToggleSidebar: () => void; onSearch: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const pendingG = useRef<number>(0);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === "Escape" && open) { setOpen(false); return; }
      if (document.querySelector('[role="dialog"][aria-modal="true"]:not([data-shortcuts])')) return; // another dialog owns the keyboard
      if (pendingG.current && Date.now() - pendingG.current < 1200) {
        pendingG.current = 0;
        const hit = GO_TO.find((g) => g.key === e.key.toLowerCase());
        if (hit) { e.preventDefault(); setOpen(false); router.push(hit.href); }
        return;
      }
      switch (e.key) {
        case "g": pendingG.current = Date.now(); return;
        case "?": e.preventDefault(); opener.current = document.activeElement as HTMLElement; setOpen((o) => !o); return;
        case "/": e.preventDefault(); onSearch(); return;
        case "[": e.preventDefault(); onToggleSidebar(); return;
        case "L": setThemePref("light"); return;
        case "D": setThemePref("dark"); return;
        case "S": setThemePref("system"); return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, router, onSearch, onToggleSidebar]);

  // The account menu and search can open the list too.
  useEffect(() => {
    const show = () => { opener.current = document.activeElement as HTMLElement; setOpen(true); };
    window.addEventListener(SHORTCUTS_EVENT, show);
    return () => window.removeEventListener(SHORTCUTS_EVENT, show);
  }, []);

  useEffect(() => {
    if (open) dialog.current?.focus();
    else opener.current?.focus?.();
  }, [open]);

  if (!open) return null;
  return (
    <div onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
      style={{ position: "fixed", inset: 0, background: "var(--scrim)", display: "grid", placeItems: "center", zIndex: 60, padding: 16 }}>
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" data-shortcuts className="card rise"
        style={{ width: 560, maxWidth: "100%", maxHeight: "calc(100vh - 32px)", overflowY: "auto", boxShadow: "var(--shadow-overlay)", display: "grid", gap: 16, padding: 24, outline: "none" }}>
        <div className="row">
          <h3 id="shortcuts-title">Keyboard shortcuts</h3>
          <div className="spacer" />
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 20 }}>
          <section>
            <p className="eyebrow" style={{ marginBottom: 8 }}>Go to</p>
            <dl style={{ margin: 0, display: "grid", gap: 8 }}>
              {GO_TO.map((g) => (
                <div key={g.key} className="row" style={{ justifyContent: "space-between" }}>
                  <dt>{g.label}</dt><dd style={{ margin: 0 }}><kbd>g</kbd> <kbd>{g.key}</kbd></dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <p className="eyebrow" style={{ marginBottom: 8 }}>Anywhere</p>
            <dl style={{ margin: 0, display: "grid", gap: 8 }}>
              {OTHER.map((o) => (
                <div key={o.label} className="row" style={{ justifyContent: "space-between", gap: 16 }}>
                  <dt>{o.label}</dt><dd style={{ margin: 0, whiteSpace: "nowrap" }}>{o.keys.map((k, i) => <span key={k}>{i > 0 && " "}<kbd>{k}</kbd></span>)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
