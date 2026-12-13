"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import { ErrorNote, GateCard, SkeletonRows, errMsg } from "../_commerce/Dialog";
import ui from "../_commerce/ui.module.css";
import s from "./inbox.module.css";

type Enquiry = {
  id: string;
  status: "new" | "read" | "replied";
  createdAt: string;
  payloadJson: { name?: string; contact?: string; message?: string };
};

const STATUS: Record<Enquiry["status"], [string, "info" | "neutral" | "success"]> = { new: ["New", "info"], read: ["Read", "neutral"], replied: ["Replied", "success"] };

const isEmail = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.trim());
/** Phone numbers in Ghana format ("024 123 4567", "+233 24 123 4567") -> wa.me digits ("233241234567"). */
function whatsappNumber(c: string): string | null {
  const digits = c.replace(/[^\d+]/g, "");
  if (!/^\+?\d{9,15}$/.test(digits)) return null;
  if (digits.startsWith("+")) return digits.slice(1);
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) return `233${digits.slice(1)}`;
  return digits;
}

function when(iso: string, long = false) {
  const d = new Date(iso);
  const now = new Date();
  if (long) return d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Inbox: enquiries sent from the live site's contact form (KRE-ENQ-01). */
export default function InboxPage() {
  return (
    <AppShell active="Inbox">
      <InboxContent />
    </AppShell>
  );
}

function Header() {
  return (
    <div className={ui.header}>
      <div className={ui.titles}>
        <h2>Inbox</h2>
        <p className="muted">Messages people send from your site&apos;s contact form. Reply by email or WhatsApp.</p>
      </div>
    </div>
  );
}

function InboxContent() {
  const { project, loading } = useWorkspace();
  if (loading) return <><Header /><section className={`card ${ui.tableCard}`}><SkeletonRows /></section></>;
  if (!project) {
    return (
      <>
        <Header />
        <GateCard icon="/icons/inbox-active.svg" title="Start a project first" body="Enquiries arrive here once your site is live and visitors use the contact form."
          action={<Link href="/welcome" className={ui.linkBtn}>Choose what to launch</Link>} />
      </>
    );
  }
  return <Inbox projectId={project.id} projectName={project.name} live={project.status === "live"} />;
}

function Inbox({ projectId, projectName, live }: { projectId: string; projectName: string; live: boolean }) {
  const { refresh } = useWorkspace();
  const [items, setItems] = useState<Enquiry[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"new" | "all">("new");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const list = await api<Enquiry[]>(`/projects/${projectId}/enquiries`);
      setItems(list);
      // Open on "All" when there's nothing new, so people still see past messages.
      if (!list.some((e) => e.status === "new")) setTab("all");
    } catch (e) {
      setError(errMsg(e, "We couldn't load your enquiries."));
      setItems([]);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const newCount = items?.filter((e) => e.status === "new").length ?? 0;
  const shown = useMemo(() => (items ?? []).filter((e) => tab === "all" || e.status === "new"), [items, tab]);
  const selected = items?.find((e) => e.id === selectedId) ?? null;

  async function markRead(e: Enquiry) {
    setMarking(true); setMarkError("");
    try {
      await api(`/projects/${projectId}/enquiries/${e.id}/read`, { method: "POST" });
      setItems((list) => (list ?? []).map((x) => (x.id === e.id ? { ...x, status: "read" } : x)));
      void refresh(); // updates the sidebar badge
    } catch (err) {
      setMarkError(errMsg(err, "We couldn't mark this as read."));
    } finally {
      setMarking(false);
    }
  }

  return (
    <>
      <Header />
      {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}
      <section className={`card ${ui.tableCard}`} aria-label="Enquiries">
        <div className={ui.toolbar}>
          <div role="tablist" aria-label="Enquiries" className={ui.tabs}>
            <button type="button" role="tab" aria-selected={tab === "new"} aria-controls="inbox-panel" className={ui.tab} onClick={() => setTab("new")}>
              New {newCount > 0 && <span className={ui.count} aria-label={`${newCount} new`}>{newCount}</span>}
            </button>
            <button type="button" role="tab" aria-selected={tab === "all"} aria-controls="inbox-panel" className={ui.tab} onClick={() => setTab("all")}>All</button>
          </div>
          <div className={ui.toolbarEnd}>
            <Button variant="plain" onClick={() => { setItems(null); void load(); }}>Refresh</Button>
          </div>
        </div>

        <div id="inbox-panel" role="tabpanel">
          {items === null ? <SkeletonRows rows={5} /> : items.length === 0 ? (
            <div className={ui.tableEmpty} style={{ padding: "48px 20px" }}>
              <div className={ui.illustration}><img src="/icons/inbox-active.svg" alt="" width={44} height={44} /></div>
              <strong>No enquiries yet</strong>
              <span className="muted" style={{ maxWidth: 420 }}>
                {live ? `When someone sends a message from ${projectName}'s contact form, it lands here and we email you.` : `Once ${projectName} is live, messages from its contact form land here.`}
              </span>
              {!live && <Link href="/sites" className={ui.linkBtn}>Go to your sites</Link>}
            </div>
          ) : (
            <div className={`${s.layout} ${selected ? s.hasSelection : s.noSelection}`}>
              {shown.length === 0 ? (
                <div className={ui.tableEmpty} style={{ borderTop: 0, borderRight: "1px solid var(--border)" }}>
                  <strong>You&apos;re all caught up</strong>
                  <button type="button" className={ui.linkBtn} onClick={() => setTab("all")}>See all enquiries</button>
                </div>
              ) : (
                <ul className={s.list} aria-label={tab === "new" ? "New enquiries" : "All enquiries"}>
                  {shown.map((e) => (
                    <li key={e.id} className={e.status === "new" ? s.unread : undefined}>
                      <button type="button" className={s.itemBtn} aria-current={e.id === selectedId} onClick={() => { setSelectedId(e.id); setMarkError(""); }}>
                        <span className={s.itemTop}>
                          {e.status === "new" && <span className={s.dot} aria-label="New" />}
                          <span className={s.itemName}>{e.payloadJson?.name || "Someone"}</span>
                          <span className={s.itemTime}>{when(e.createdAt)}</span>
                        </span>
                        <span className={s.itemPreview}>{e.payloadJson?.message || "No message"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className={s.pane} aria-live="polite">
                {selected ? (
                  <Reading enquiry={selected} projectName={projectName} marking={marking} markError={markError}
                    onBack={() => setSelectedId(null)} onMarkRead={() => markRead(selected)} />
                ) : (
                  <div className={s.paneEmpty}>
                    <strong>Pick a message to read it</strong>
                    <span className="muted">You can reply by email or WhatsApp straight from here.</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function Reading({ enquiry, projectName, marking, markError, onBack, onMarkRead }: {
  enquiry: Enquiry; projectName: string; marking: boolean; markError: string; onBack: () => void; onMarkRead: () => void;
}) {
  const { name = "Someone", contact = "", message = "" } = enquiry.payloadJson ?? {};
  const email = isEmail(contact) ? contact.trim() : null;
  const wa = email ? null : whatsappNumber(contact);
  const first = name.split(/\s+/)[0] || "there";
  const greeting = `Hi ${first}, thanks for your message to ${projectName}. `;
  const [label, tone] = STATUS[enquiry.status];

  return (
    <>
      <button type="button" className={`${ui.linkBtn} ${s.backBtn}`} onClick={onBack}>← All messages</button>
      <div className={s.paneHead}>
        <div className={s.paneTitles}>
          <h3>{name}</h3>
          <span className={s.contact}>{contact || "No contact details given"}</span>
          <span className="muted" style={{ fontSize: 12 }}>{when(enquiry.createdAt, true)}</span>
        </div>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <div className={s.message}>{message || "They didn't write a message."}</div>
      {markError && <ErrorNote>{markError}</ErrorNote>}
      <div className={s.actions}>
        {email && (
          <a className={s.linkButton} href={`mailto:${email}?subject=${encodeURIComponent(`Re: your enquiry to ${projectName}`)}&body=${encodeURIComponent(greeting)}`}>Reply by email</a>
        )}
        {wa && (
          <>
            <a className={s.linkButton} href={`https://wa.me/${wa}?text=${encodeURIComponent(greeting)}`} target="_blank" rel="noopener noreferrer">
              Reply on WhatsApp<span className={ui.srOnly}> (opens in a new tab)</span>
            </a>
            <a className={`${s.linkButton} ${s.linkSecondary}`} href={`tel:${contact.replace(/[^\d+]/g, "")}`}>Call</a>
          </>
        )}
        {enquiry.status === "new" && (
          <Button variant="secondary" onClick={onMarkRead} disabled={marking}>{marking ? "Marking…" : "Mark as read"}</Button>
        )}
      </div>
      {!email && !wa && contact && <p className="muted" style={{ fontSize: 12 }}>We can&apos;t tell if this is an email or a phone number, so copy it to reply.</p>}
    </>
  );
}
