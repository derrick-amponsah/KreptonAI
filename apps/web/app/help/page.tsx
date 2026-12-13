"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import s from "./help.module.css";

/** Help (top bar "?" and search fallback). Not a Figma frame; built in the same style. */
const TOPICS: { q: string; a: string; link?: { href: string; label: string }; tags: string }[] = [
  { q: "How do I get my first site online?", a: "Answer three welcome questions, fill in your business brief, generate a first draft with AI, review it, preview it on a phone and fix anything flagged, then publish. The setup guide on Home tracks each step.", link: { href: "/", label: "Open the setup guide" }, tags: "start setup publish launch draft" },
  { q: "Does Krepton make up facts about my business?", a: "No. Krepton only uses what you write in your brief. Prices, opening hours, testimonials and similar claims the AI can’t confirm are flagged in the editor for you to confirm or replace before you publish.", tags: "ai claims facts brief editor" },
  { q: "How do customers contact me?", a: "Choose the main action in your brief: order on WhatsApp, send an enquiry, call, or buy online. Enquiries arrive in Messages and by email, and you can reply from there.", link: { href: "/messages", label: "Go to Messages" }, tags: "enquiry whatsapp call messages contact reply" },
  { q: "How do I sell products and take mobile money?", a: "Add products with prices in cedis, set a delivery charge and connect a payment provider under Checkout setup. Shoppers see the full total, including delivery, VAT and levies, before they pay with MTN MoMo, Telecel Cash or AT Money.", link: { href: "/products", label: "Go to Products" }, tags: "store products checkout momo mobile money payment" },
  { q: "When should I fulfil an order?", a: "Only fulfil orders marked Paid. Paid means your payment provider confirmed the money. Pending payments update on their own; a pending order can’t be fulfilled until it’s confirmed.", link: { href: "/orders", label: "Go to Orders" }, tags: "orders fulfil paid pending" },
  { q: "How do I add someone to help me?", a: "From Team, invite people who already have a Krepton account and give them a role on each site: editor, publisher, reviewer or store operator.", link: { href: "/team", label: "Go to Team" }, tags: "team invite roles editor publisher" },
  { q: "I forgot my password", a: "Use “Forgot password?” on the sign-in page. We email a link that works for 1 hour. Setting a new password signs you out on your other devices.", link: { href: "/forgot-password", label: "Reset password" }, tags: "password reset sign in account" },
  { q: "How do I sign out of other devices?", a: "Settings lists every browser where your account is signed in. Choose “Sign out of all other browsers”.", link: { href: "/settings", label: "Open Settings" }, tags: "sessions devices security sign out" },
  { q: "Where do I see my customers?", a: "Customers lists everyone who has ordered from you or sent a message, with what they spent and when they last ordered. Add notes and tags to remember who is a regular or a wholesale buyer.", link: { href: "/customers", label: "Go to Customers" }, tags: "customers buyers notes tags regular wholesale" },
  { q: "How do I see how my site is doing?", a: "Analytics shows revenue, orders and your average order for the last 7, 30 or 90 days, compared with the period before. Revenue and orders come from your real paid orders. Visit figures appear once visit tracking is collecting.", link: { href: "/analytics", label: "Open Analytics" }, tags: "analytics revenue sales visitors funnel report stats" },
  { q: "How do I change the words and pages on my site?", a: "Open Design & pages from the side menu. Edit the text on any page, ask AI to rework a section, add or reorder pages, and preview on a phone. Nothing goes live until you publish.", link: { href: "/sites", label: "Go to Sites" }, tags: "design pages editor edit text sections ai preview" },
  { q: "How do I publish, or connect my own domain?", a: "Domain & publishing shows your Krepton address, lets you publish or take the site offline, and connects a domain you own. Your site keeps working on the Krepton address while a new domain is set up.", link: { href: "/sites", label: "Go to Sites" }, tags: "domain publish publishing address offline dns" },
  { q: "Can I use my own domain?", a: "Yes. Your site always works at its Krepton address. You can connect your own domain later; it keeps working on the Krepton address while the domain is set up.", link: { href: "/sites", label: "Go to Sites" }, tags: "domain address hosting" },
];

export default function HelpPage() {
  return (
    <AppShell active="Help" width={1000}>
      <HelpContent />
    </AppShell>
  );
}

function HelpContent() {
  const [q, setQ] = useState("");
  useEffect(() => setQ(new URLSearchParams(window.location.search).get("q") ?? ""), []);
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return TOPICS.filter((t) => words.every((w) => `${t.q} ${t.a} ${t.tags}`.toLowerCase().includes(w)));
  }, [q]);

  return (
    <>
      <header className={s.head}><p className="eyebrow">Help</p><h1>How can we help?</h1><p className="muted">Short answers in plain words. Search, or open a card.</p></header>
      <label className={s.search}>
        <span>Search help</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: mobile money, publish, password" />
      </label>
      <p className={s.srOnly} role="status" aria-live="polite">{hits.length} {hits.length === 1 ? "answer" : "answers"} found</p>
      <div className={s.grid}>
        {hits.length === 0 && (
          <div className="card"><strong>No answers match “{q}”.</strong><p className="muted" style={{ marginTop: 4 }}>Try fewer or different words, for example “orders” or “publish”.</p></div>
        )}
        {hits.map((t) => (
          <details key={t.q} className={`card ${s.topic}`} open={hits.length <= 2}>
            <summary>{t.q}</summary>
            <p className="muted">{t.a}</p>
            {t.link && <p><Link href={t.link.href}>{t.link.label}</Link></p>}
          </details>
        ))}
      </div>
    </>
  );
}
