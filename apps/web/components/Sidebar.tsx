"use client";
import Link from "next/link";
import { ProgressBar } from "./ProgressBar";

export type NavLabel = "Home" | "Sites" | "Inbox" | "Products" | "Orders" | "Team" | "Settings";

type NavItem = { href: string; label: Exclude<NavLabel, "Settings">; icon: string; key: string };

/** Grouped so the column reads as sections rather than one long list. */
const GROUPS: { title: string; items: NavItem[] }[] = [
  { title: "Workspace", items: [
    { href: "/", label: "Home", icon: "home", key: "h" },
    { href: "/sites", label: "Sites", icon: "sites", key: "s" },
    { href: "/inbox", label: "Inbox", icon: "inbox", key: "i" },
  ] },
  { title: "Store", items: [
    { href: "/products", label: "Products", icon: "products", key: "p" },
    { href: "/orders", label: "Orders", icon: "orders", key: "o" },
  ] },
  { title: "People", items: [
    { href: "/team", label: "Team", icon: "team", key: "t" },
  ] },
];

const STATUS: Record<string, string> = { live: "Live", draft: "Draft", offline: "Offline" };

type Props = {
  active?: NavLabel;
  setup?: { done: number; total: number };
  inboxCount?: number;
  collapsed?: boolean;
  onToggle?: () => void;
  site?: { name: string; status: string; type: string } | null;
};

/**
 * Figma component "Sidebar": six destinations plus Settings; the setup guide card stays until setup is done.
 * In the light theme it uses the brand indigo (the "sidebar" tokens in globals.css). It can be collapsed to
 * icons only ("[" or the button at the bottom); the choice is remembered.
 */
export function Sidebar({ active, setup, inboxCount = 0, collapsed = false, onToggle, site }: Props) {
  const tip = (label: string, key: string) => (collapsed ? `${label} (g then ${key})` : undefined);
  const link = (n: { href: string; label: string; icon: string; key: string }, on: boolean, badge?: number) => (
    <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className="nav-item" title={tip(n.label, n.key)}
      aria-label={collapsed ? (badge ? `${n.label}, ${badge} new` : n.label) : undefined}>
      <img alt="" src={`/icons/${n.icon}${on && n.icon !== "settings" && n.icon !== "help" ? "-active" : ""}.svg`} width={18} height={18} />
      <span className="nav-label">{n.label}</span>
      {!!badge && <span className="nav-badge" aria-label={`${badge} new`}>{badge}</span>}
    </Link>
  );

  return (
    <nav aria-label="Main" className="sidebar" data-collapsed={collapsed}>
      <div className="sidebar-scroll">
      {site && (
        <Link href="/sites" className="sidebar-site" title={collapsed ? `${site.name} · ${STATUS[site.status] ?? site.status}` : "Switch site"}>
          <span className="sidebar-site-mark" aria-hidden>{site.name.trim().charAt(0).toUpperCase() || "S"}</span>
          <span className="sidebar-site-text nav-label">
            <strong>{site.name}</strong>
            <span><i data-status={site.status} aria-hidden />{STATUS[site.status] ?? site.status} · {site.type === "store" ? "Online store" : site.type === "landing" ? "Landing page" : "Website"}</span>
          </span>
        </Link>
      )}

      {GROUPS.map((g) => (
        <div key={g.title} className="sidebar-group" role="group" aria-label={g.title}>
          <p className="sidebar-heading nav-label">{g.title}</p>
          {g.items.map((n) => link(n, n.label === active, n.label === "Inbox" ? inboxCount : undefined))}
        </div>
      ))}

      </div>

      <div className="sidebar-bottom">
      {setup && setup.done < setup.total && (
        <Link href="/" className="setup-card">
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
            <img alt="" src="/icons/sparkles.svg" width={16} height={16} />Setup guide
          </span>
          <span className="setup-card-meta">{setup.done} of {setup.total} steps done</span>
          <ProgressBar value={setup.done / setup.total} height={6} />
        </Link>
      )}

      <div className="sidebar-group">
        {link({ href: "/help", label: "Help", icon: "help", key: "?" }, false)}
        {link({ href: "/settings", label: "Settings", icon: "settings", key: "," }, active === "Settings")}
        {onToggle && (
          <button type="button" className="nav-item collapse-btn" onClick={onToggle} aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={`${collapsed ? "Expand" : "Collapse"} sidebar ([)`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
              style={{ transform: collapsed ? "rotate(180deg)" : undefined, flex: "none" }}>
              <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 10l-2 2 2 2" />
            </svg>
            <span className="nav-label">Collapse</span>
          </button>
        )}
      </div>
      </div>
    </nav>
  );
}
