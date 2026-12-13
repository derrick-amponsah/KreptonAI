"use client";
import Link from "next/link";
import { ProgressBar } from "./ProgressBar";

/** "Inbox" is the old name for Messages and is still accepted. */
export type NavLabel =
  | "Home" | "Orders" | "Products" | "Customers" | "Messages" | "Inbox" | "Analytics"
  | "Design" | "Domain" | "Sites" | "Team" | "Settings" | "Help";

type Item = { label: Exclude<NavLabel, "Inbox">; text: string; href: string; icon: string; key: string };

const MAIN: Item[] = [
  { label: "Home", text: "Home", href: "/", icon: "home", key: "h" },
  { label: "Orders", text: "Orders", href: "/orders", icon: "orders", key: "o" },
  { label: "Products", text: "Products", href: "/products", icon: "products", key: "p" },
  { label: "Customers", text: "Customers", href: "/customers", icon: "customers", key: "c" },
  { label: "Messages", text: "Messages", href: "/messages", icon: "inbox", key: "m" },
  { label: "Analytics", text: "Analytics", href: "/analytics", icon: "analytics", key: "a" },
];

const STATUS: Record<string, string> = { live: "Live", draft: "Draft", offline: "Offline" };
const TYPE: Record<string, string> = { store: "Online store", landing: "Landing page", website: "Website" };

type Props = {
  active?: NavLabel;
  setup?: { done: number; total: number };
  inboxCount?: number;
  toShip?: number;
  collapsed?: boolean;
  onToggle?: () => void;
  site?: { id: string; name: string; status: string; type: string } | null;
};

/**
 * The workspace sidebar. Daily work sits at the top (orders, products, customers, messages, analytics),
 * the site itself in its own group, and account items at the bottom. It can be collapsed to icons ("[").
 */
export function Sidebar({ active, setup, inboxCount = 0, toShip = 0, collapsed = false, onToggle, site }: Props) {
  const current: Exclude<NavLabel, "Inbox"> | undefined = active === "Inbox" ? "Messages" : active;
  const tip = (text: string, key: string) => (collapsed ? `${text} (g then ${key})` : undefined);
  const siteBase = site ? `/sites/${site.id}` : "/sites";
  const SITE: Item[] = [
    { label: "Design", text: "Design & pages", href: site ? `${siteBase}/editor` : "/sites", icon: "design", key: "d" },
    { label: "Domain", text: "Domain & publishing", href: site ? `${siteBase}/domain` : "/sites", icon: "domain", key: "w" },
  ];
  const badgeFor = (label: string) => (label === "Orders" ? toShip : label === "Messages" ? inboxCount : 0);

  const link = (n: Item) => {
    const on = n.label === current;
    const badge = badgeFor(n.label);
    return (
      <Link key={n.label} href={n.href} aria-current={on ? "page" : undefined} className="nav-item" title={tip(n.text, n.key)}
        aria-label={collapsed ? (badge ? `${n.text}, ${badge} new` : n.text) : undefined}>
        <img alt="" src={`/icons/${n.icon}${on && n.icon !== "settings" && n.icon !== "help" ? "-active" : ""}.svg`} width={18} height={18} />
        <span className="nav-label">{n.text}</span>
        {badge > 0 && <span className="nav-badge" aria-label={`${badge} new`}>{badge}</span>}
      </Link>
    );
  };

  return (
    <nav aria-label="Main" className="sidebar" data-collapsed={collapsed}>
      {site && (
        <Link href="/sites" className="sidebar-site" title={collapsed ? `${site.name} · ${STATUS[site.status] ?? site.status}` : "All your sites"}>
          <span className="sidebar-site-mark" aria-hidden>{site.name.trim().charAt(0).toUpperCase() || "S"}</span>
          <span className="sidebar-site-text nav-label">
            <strong>{site.name}</strong>
            <span><i data-status={site.status} aria-hidden />{STATUS[site.status] ?? site.status} · {TYPE[site.type] ?? "Website"}</span>
          </span>
        </Link>
      )}

      <div className="sidebar-scroll">
        <div className="sidebar-group" role="group" aria-label="Business">{MAIN.map(link)}</div>
        <div className="sidebar-group" role="group" aria-label="Your site">
          <p className="sidebar-heading nav-label">Your site</p>
          {SITE.map(link)}
        </div>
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
          {link({ label: "Sites", text: "All sites", href: "/sites", icon: "sites", key: "s" })}
          {link({ label: "Team", text: "Team", href: "/team", icon: "team", key: "t" })}
          {link({ label: "Help", text: "Help", href: "/help", icon: "help", key: "?" })}
          {link({ label: "Settings", text: "Settings", href: "/settings", icon: "settings", key: "," })}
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
