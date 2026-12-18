"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { setThemePref } from "@/lib/theme";
import { initials, useWorkspace } from "@/lib/workspace";
import { openShortcuts } from "./Shortcuts";
import { ThemePicker } from "./ThemePicker";

/** A search result either opens a screen (href) or runs a command (run). */
type Hit = { label: string; detail: string; href?: string; run?: () => void };

const COMMANDS: Hit[] = [
  { label: "Dark theme", detail: "Appearance · Shift D", run: () => setThemePref("dark") },
  { label: "Light theme", detail: "Appearance · Shift L", run: () => setThemePref("light") },
  { label: "System theme", detail: "Appearance · match this device", run: () => setThemePref("system") },
  { label: "Keyboard shortcuts", detail: "Show all shortcuts · ?", run: openShortcuts },
];

const PAGES: Hit[] = [
  { label: "Home", detail: "Setup guide", href: "/" },
  { label: "Orders", detail: "Paid and pending orders", href: "/orders" },
  { label: "Products", detail: "What you sell", href: "/products" },
  { label: "Customers", detail: "People who buy and write in", href: "/customers" },
  { label: "Messages", detail: "Enquiries and replies", href: "/messages" },
  { label: "Analytics", detail: "Sales and visits", href: "/analytics" },
  { label: "Sites", detail: "All your sites", href: "/sites" },
  { label: "Team", detail: "People and roles", href: "/team" },
  { label: "Settings", detail: "Account and workspace", href: "/settings" },
  { label: "Help", detail: "Guides and answers", href: "/help" },
];

/** Figma component "Top bar": one search for everything, help, notifications and the workspace switcher. */
export function TopBar() {
  const router = useRouter();
  const { user, workspace, projects, project, unreadEnquiries, toShip } = useWorkspace();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const sub = project?.address?.subdomain;
  const storeHref = project && sub && project.status === "live" ? (project.type === "store" ? `/shop/${sub}` : `https://${sub}.krepton.site`) : null;

  // Ctrl K / Cmd K focuses search, as the hint in the design says.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hits = useMemo(() => {
    const all: Hit[] = [
      ...projects.map((p) => ({ label: p.name, detail: `Site · ${p.status === "live" ? "Live" : "Draft"}`, href: `/sites/${p.id}/editor` })),
      ...(project ? [
        { label: "Design & pages", detail: "Edit your site", href: `/sites/${project.id}/editor` },
        { label: "Domain & publishing", detail: "Address and going live", href: `/sites/${project.id}/domain` },
      ] : []),
      ...PAGES,
      ...COMMANDS,
    ];
    const needle = q.trim().toLowerCase();
    // With no query, list screens only; commands appear once you type ("dark", "theme", "shortcuts").
    return (needle ? all.filter((h) => `${h.label} ${h.detail}`.toLowerCase().includes(needle)) : all.filter((h) => h.href)).slice(0, 8);
  }, [q, projects, project]);

  function go(h: Hit) {
    setOpen(false); setQ("");
    if (h.run) { input.current?.blur(); h.run(); } else if (h.href) router.push(h.href);
  }
  async function signOut() {
    await api("/auth/sign-out", { method: "POST" }).catch(() => undefined);
    localStorage.removeItem("krepton.workspace");
    localStorage.removeItem("krepton.project");
    router.replace("/sign-in");
  }

  return (
    <header className="topbar" style={{ height: 56, flex: "none", display: "flex", alignItems: "center", gap: 16, padding: "0 16px 0 0", background: "var(--bg-surface)", borderBottom: "1px solid var(--border)", position: "sticky", top: 0, zIndex: 20 }}>
      <Link href="/" className="brand-cell" aria-label="Krepton AI home">
        <span className="brand-mark"><img src="/krepton-mark.svg" alt="" width={20} height={20} /></span>
        <strong className="brand-name">Krepton AI</strong>
      </Link>
      <div className="spacer" />
      <div className="topbar-search" style={{ position: "relative", width: 520, maxWidth: "100%" }}>
        <label style={{ height: 36, display: "flex", alignItems: "center", gap: 8, padding: "0 12px", borderRadius: "var(--radius-md)", border: "1px solid var(--border)", background: "var(--bg-canvas)" }}>
          <img alt="" src="/icons/search.svg" width={18} height={18} />
          <input ref={input} value={q} aria-label="Search or jump to a screen" placeholder="Search, or jump to a screen"
            role="combobox" aria-expanded={open} aria-controls="search-results" aria-autocomplete="list"
            onChange={(e) => { setQ(e.target.value); setOpen(true); setCursor(0); }}
            onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, hits.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
              if (e.key === "Enter" && hits[cursor]) go(hits[cursor]!);
              if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
            }}
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: "transparent", font: "400 14px/20px var(--font-sans)", color: "var(--text)" }} />
          <span className="muted" style={{ font: "500 12px/16px var(--font-sans)" }}>Ctrl K</span>
        </label>
        {open && (
          <ul id="search-results" role="listbox" className="card" style={{ position: "absolute", top: 42, left: 0, right: 0, margin: 0, padding: 6, listStyle: "none", boxShadow: "var(--shadow-overlay)" }}>
            {hits.length === 0 && <li className="muted" style={{ padding: "8px 10px" }}>No matches for “{q}”. Try <Link href={`/help?q=${encodeURIComponent(q)}`}>searching help</Link>.</li>}
            {hits.map((h, i) => (
              <li key={(h.href ?? "cmd") + h.label} role="option" aria-selected={i === cursor} onMouseDown={() => go(h)} onMouseEnter={() => setCursor(i)}
                style={{ padding: "8px 10px", borderRadius: "var(--radius-md)", cursor: "pointer", display: "flex", gap: 8, background: i === cursor ? "var(--brand-subtle)" : undefined }}>
                <strong style={{ fontWeight: 500 }}>{h.label}</strong><span className="muted">{h.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="spacer" />
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        {storeHref && <a href={storeHref} target="_blank" rel="noreferrer" className="view-store">View store <span aria-hidden>↗</span></a>}
        <Link href="/help" aria-label="Help" style={{ display: "grid" }}><img alt="" src="/icons/help.svg" width={20} height={20} /></Link>
        <Link href={toShip && !unreadEnquiries ? "/orders" : "/messages"} aria-label={unreadEnquiries + toShip ? `Notifications: ${unreadEnquiries} new messages, ${toShip} orders to ship` : "Notifications"} style={{ display: "grid", position: "relative" }}>
          <img alt="" src="/icons/bell.svg" width={20} height={20} />
          {unreadEnquiries + toShip > 0 && <span aria-hidden style={{ position: "absolute", top: -2, right: -2, width: 8, height: 8, borderRadius: 4, background: "var(--critical-text)", border: "2px solid var(--bg-surface)" }} />}
        </Link>
        <div style={{ position: "relative" }}>
          <button type="button" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)} onBlur={() => setTimeout(() => setMenu(false), 150)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 10px 4px 6px", borderRadius: "var(--radius-md)", border: "1px solid var(--border)", background: "var(--bg-canvas)", font: "500 14px/20px var(--font-sans)", color: "var(--text)", cursor: "pointer" }}>
            <span style={{ width: 24, height: 24, borderRadius: 12, background: "var(--brand-subtle)", color: "var(--text-link)", display: "grid", placeItems: "center", font: "500 12px/16px var(--font-sans)" }}>{initials(user?.name)}</span>
            {workspace?.name ?? "Workspace"}
          </button>
          {menu && (
            <div role="menu" className="card" style={{ position: "absolute", right: 0, top: 40, width: 240, padding: 6, boxShadow: "var(--shadow-overlay)", display: "grid" }}>
              <div style={{ padding: "8px 10px" }}><strong style={{ fontWeight: 500 }}>{user?.name}</strong><div className="muted" style={{ fontSize: 12 }}>{user?.email}</div></div>
              <div style={{ padding: "6px 10px 8px", display: "grid", gap: 6, borderBottom: "1px solid var(--border)", marginBottom: 4 }}>
                <span className="muted" style={{ font: "500 12px/16px var(--font-sans)" }}>Theme</span>
                <ThemePicker compact />
              </div>
              <Link role="menuitem" href="/settings" className="menu-item">Settings</Link>
              <button role="menuitem" type="button" className="menu-item" onMouseDown={(e) => { e.preventDefault(); setMenu(false); openShortcuts(); }}>
                <span style={{ display: "flex", justifyContent: "space-between" }}>Keyboard shortcuts <kbd>?</kbd></span>
              </button>
              <button role="menuitem" type="button" className="menu-item" onMouseDown={signOut}>Sign out</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
