"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { formatMoney, parseMajor } from "@/lib/currency";
import { useWorkspace } from "@/lib/workspace";
import { ErrorNote, GateCard, SkeletonRows, errMsg } from "../_commerce/Dialog";
import ui from "../_commerce/ui.module.css";
import { contactKey, firstName, isEmail, timeAgo, whatsappLink, whatsappNumber } from "../customers/_lib/contact";
import s from "./messages.module.css";

type Status = "new" | "read" | "replied";
type Enquiry = { id: string; status: Status; createdAt: string; payloadJson: { name?: string; contact?: string; message?: string } };
type Channel = "email" | "whatsapp" | "note";
type Msg = {
  id: string; direction: "inbound" | "outbound" | "note"; channel: "form" | "email" | "whatsapp" | "phone" | "note"; body: string; createdAt: string;
  deliveryState?: string | null; retry?: { body: string; channel: Channel };
};
type Product = { id: string; name: string; priceMinor: string; currency: string; state: "draft" | "published" | "removed" };

const STATUS: Record<Status, [string, "info" | "neutral" | "success"]> = { new: ["New", "info"], read: ["Read", "neutral"], replied: ["Replied", "success"] };
const LEADS = [["3 days", "3 days"], ["1 week", "1 week"], ["2 weeks", "2 weeks"], ["4 weeks", "4 weeks"], ["6 weeks", "6 weeks"]] as const;
const subjectOf = (m?: string) => { const t = (m ?? "").replace(/\s+/g, " ").trim(); return t.length > 40 ? `${t.slice(0, 40).trimEnd()}…` : t || "No message"; };
const delivery = (d?: string | null) => (d === "failed" ? "Failed" : d === "delivered" ? "Delivered" : d === "read" ? "Read" : d === "sent" ? "Sent" : "");

export default function MessagesPage() {
  return (
    <AppShell active="Messages" width={1280}>
      <MessagesContent />
    </AppShell>
  );
}

function Header() {
  return (
    <div className={ui.titles}>
      <span className="eyebrow">From your contact form and order pages</span>
      <h1 style={{ margin: 0 }}>Messages</h1>
    </div>
  );
}

function MessagesContent() {
  const { project, loading } = useWorkspace();
  if (loading) return <><Header /><section className={`card ${ui.tableCard}`}><SkeletonRows /></section></>;
  if (!project) {
    return (
      <>
        <Header />
        <GateCard icon="/icons/inbox-active.svg" title="Start a project first" body="Messages arrive here once your site is live and visitors use the contact form."
          action={<Link href="/welcome" className={ui.linkBtn}>Choose what to launch</Link>} />
      </>
    );
  }
  return <Messages projectId={project.id} projectName={project.name} />;
}

function Messages({ projectId, projectName }: { projectId: string; projectName: string }) {
  const { refresh, currency } = useWorkspace();
  const [items, setItems] = useState<Enquiry[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "new" | "replied">("all");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [composerText, setComposerText] = useState("");
  const [quoteOpen, setQuoteOpen] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const list = await api<Enquiry[]>(`/projects/${projectId}/enquiries`);
      setItems(list);
    } catch (e) { setError(errMsg(e, "We couldn't load your messages.")); setItems([]); }
  }, [projectId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    api<Product[]>(`/projects/${projectId}/products`).then((p) => setProducts(p.filter((x) => x.state === "published"))).catch(() => setProducts([]));
  }, [projectId]);
  useEffect(() => { // ?e= opens a message straight away
    const e = new URLSearchParams(window.location.search).get("e");
    if (e) setSelectedId(e);
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (items ?? []).filter((e) => {
      if (filter === "new" && e.status !== "new") return false;
      if (filter === "replied" && e.status !== "replied") return false;
      if (!needle) return true;
      const p = e.payloadJson ?? {};
      return [p.name, p.contact, p.message].some((v) => (v ?? "").toLowerCase().includes(needle));
    });
  }, [items, filter, q]);
  const newCount = items?.filter((e) => e.status === "new").length ?? 0;
  // On a wide screen the thread pane would sit empty, so open the newest message once the list has loaded.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !items || items.length === 0 || selectedId) return;
    autoOpened.current = true;
    if (window.matchMedia("(min-width: 900px)").matches) setSelectedId(items[0]!.id);
  }, [items, selectedId]);
  const selected = items?.find((e) => e.id === selectedId) ?? null;

  async function open(e: Enquiry) {
    setSelectedId(e.id); setComposerText("");
    if (e.status === "new") {
      setItems((l) => (l ?? []).map((x) => (x.id === e.id ? { ...x, status: "read" } : x)));
      try { await api(`/projects/${projectId}/enquiries/${e.id}/read`, { method: "POST" }); void refresh(); }
      catch { setItems((l) => (l ?? []).map((x) => (x.id === e.id ? { ...x, status: "new" } : x))); }
    }
  }
  const setStatus = (id: string, status: Status) => setItems((l) => (l ?? []).map((x) => (x.id === id ? { ...x, status } : x)));

  return (
    <>
      <Header />
      {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}
      <section className={`card ${s.card} ${selected ? s.hasThread : s.noThread}`} aria-label="Messages">
        {items === null ? <SkeletonRows rows={6} /> : items.length === 0 ? (
          <div className={s.bigEmpty}>
            <div className={ui.illustration}><img src="/icons/inbox-active.svg" alt="" width={44} height={44} /></div>
            <strong>No messages yet</strong>
            <span className="muted" style={{ maxWidth: 440 }}>
              When someone sends an enquiry from the contact form on {projectName}, it lands here and we email you. You can reply by email or WhatsApp.
            </span>
          </div>
        ) : (
          <div className={s.grid}>
            <div className={s.list}>
              <div className={s.listHead}>
                <div className={s.chips} role="group" aria-label="Filter messages">
                  {(["all", "new", "replied"] as const).map((f) => (
                    <button key={f} type="button" className={s.chip} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                      {f === "all" ? "All" : f === "new" ? `New${newCount ? ` (${newCount})` : ""}` : "Replied"}
                    </button>
                  ))}
                </div>
                <input className={ui.searchInput} style={{ width: "100%" }} type="search" placeholder="Search messages" aria-label="Search messages" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              {shown.length === 0 ? (
                <p className="muted" style={{ padding: 20, textAlign: "center" }}>{q ? "Nothing matches your search." : filter === "new" ? "You're all caught up." : "No messages here."}</p>
              ) : (
                <ul className={s.items} aria-label="Conversations">
                  {shown.map((e) => {
                    const [label, tone] = STATUS[e.status];
                    return (
                      <li key={e.id}>
                        <button type="button" className={s.item} aria-current={e.id === selectedId ? "true" : undefined} onClick={() => void open(e)}>
                          <span className={s.itemTop}>
                            {e.status === "new" && <span className={s.dot} role="img" aria-label="Unread" />}
                            <span className={`${s.itemName} ${e.status === "new" ? s.bold : ""}`}>{e.payloadJson?.name || "Someone"}</span>
                            <span className={s.time}>{timeAgo(e.createdAt)}</span>
                          </span>
                          <span className={s.subject}>{subjectOf(e.payloadJson?.message)}</span>
                          <span className={`${s.status} ${s[`st_${tone}`]}`}>{label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className={s.thread}>
              {selected ? (
                <Thread key={selected.id} projectId={projectId} projectName={projectName} enquiry={selected} composerText={composerText} setComposerText={setComposerText}
                  onBack={() => setSelectedId(null)} onStatus={(st) => setStatus(selected.id, st)} />
              ) : (
                <div className={s.bigEmpty}><strong>Pick a message to read it</strong><span className="muted">Replies and notes you add show up in the conversation.</span></div>
              )}
            </div>

            {selected && (
              <QuotePanel key={`q${selected.id}`} products={products} currency={currency} name={selected.payloadJson?.name} open={quoteOpen} setOpen={setQuoteOpen}
                onUse={(t) => { setComposerText(t); setQuoteOpen(false); setTimeout(() => document.getElementById("reply-box")?.focus(), 0); }} />
            )}
          </div>
        )}
      </section>
    </>
  );
}

function Thread({ projectId, projectName, enquiry, composerText, setComposerText, onBack, onStatus }: {
  projectId: string; projectName: string; enquiry: Enquiry; composerText: string; setComposerText: (t: string) => void; onBack: () => void; onStatus: (s: Status) => void;
}) {
  const { name = "Someone", contact = "", message = "" } = enquiry.payloadJson ?? {};
  const email = isEmail(contact) ? contact.trim() : null;
  const wa = email ? null : whatsappNumber(contact);
  const first = firstName(name);
  const channels: Channel[] = [...(email ? (["email"] as const) : []), ...(wa ? (["whatsapp"] as const) : []), "note"];
  const [channel, setChannel] = useState<Channel>(channels[0]!);
  const [messages, setMessages] = useState<Msg[]>([{ id: "original", direction: "inbound", channel: "form", body: message || "They didn't write a message.", createdAt: enquiry.createdAt }]);
  const [threadNote, setThreadNote] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    // CONTRACT: enquiry.thread
    api<{ messages?: Msg[] }>(`/projects/${projectId}/enquiries/${enquiry.id}`)
      .then((r) => {
        if (!alive || !r.messages?.length) return;
        setMessages(r.messages.some((m) => m.direction === "inbound") ? r.messages : [{ id: "original", direction: "inbound", channel: "form", body: message, createdAt: enquiry.createdAt }, ...r.messages]);
      })
      .catch(() => { if (alive) setThreadNote("Replies you send from here may not be saved in the conversation yet."); });
    return () => { alive = false; };
  }, [projectId, enquiry.id, enquiry.createdAt, message]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [messages.length]);

  async function send(body: string, ch: Channel, retryId?: string) {
    const text = body.trim();
    if (!text) return;
    setErr(""); setInfo(""); setSending(true);
    let popup = false;
    if (ch === "whatsapp" && wa) { window.open(whatsappLink(wa, text), "_blank", "noopener,noreferrer"); popup = true; }
    try {
      // CONTRACT: enquiry.reply
      const r = await api<Partial<Msg> & { whatsappUrl?: string }>(`/projects/${projectId}/enquiries/${enquiry.id}/messages`, { method: "POST", body: JSON.stringify({ body: text, channel: ch }) });
      const m: Msg = {
        id: r.id ?? `local-${Date.now()}`, direction: ch === "note" ? "note" : "outbound", channel: ch, body: r.body ?? text, createdAt: r.createdAt ?? new Date().toISOString(),
        deliveryState: r.deliveryState ?? (ch === "note" ? null : "sent"),
      };
      setMessages((l) => [...l.filter((x) => x.id !== retryId), m]);
      if (ch !== "note") onStatus("replied");
      setComposerText("");
    } catch (e) {
      if (ch === "whatsapp" && popup) {
        setMessages((l) => [...l.filter((x) => x.id !== retryId), { id: `local-${Date.now()}`, direction: "outbound", channel: "whatsapp", body: text, createdAt: new Date().toISOString(), deliveryState: "sent" }]);
        setInfo("WhatsApp is open. We couldn't save a copy of this reply here.");
        setComposerText("");
      } else if (ch === "note") {
        setErr("Notes aren't available yet.");
      } else {
        const id = retryId ?? `failed-${Date.now()}`;
        setMessages((l) => [...l.filter((x) => x.id !== id), { id, direction: "outbound", channel: ch, body: text, createdAt: new Date().toISOString(), deliveryState: "failed", retry: { body: text, channel: ch } }]);
        setErr(errMsg(e, "We couldn't send that."));
        setComposerText("");
      }
    } finally { setSending(false); }
  }

  async function markReplied() {
    setErr(""); setInfo("");
    try {
      // CONTRACT: enquiry.reply (a note marks the enquiry as replied)
      await api(`/projects/${projectId}/enquiries/${enquiry.id}/messages`, { method: "POST", body: JSON.stringify({ body: "Marked as replied", channel: "note" }) });
      onStatus("replied");
      setMessages((l) => [...l, { id: `local-${Date.now()}`, direction: "note", channel: "note", body: "Marked as replied", createdAt: new Date().toISOString() }]);
    } catch { setErr("We can't mark this as replied yet. It isn't available yet."); }
  }

  const key = contactKey(contact);
  const [label, tone] = STATUS[enquiry.status];
  const groups = useMemo(() => {
    const out: { day: string; items: Msg[] }[] = [];
    for (const m of messages) {
      const day = new Date(m.createdAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(m); else out.push({ day, items: [m] });
    }
    return out;
  }, [messages]);

  return (
    <>
      <div className={s.threadHead}>
        <button type="button" className={`${ui.linkBtn} ${s.back}`} onClick={onBack}>← Back</button>
        <div className={s.titles}>
          <h2 className={s.title}>{subjectOf(message)}</h2>
          <span className="muted">{name} · {contact || "No contact given"} · via contact form</span>
        </div>
        <Badge tone={tone}>{label}</Badge>
        {key && <Link className={s.profile} href={`/customers?c=${encodeURIComponent(key)}`}>Profile</Link>}
      </div>
      {threadNote && <p className={`muted ${s.fine}`}>{threadNote}</p>}

      <div className={s.messages} aria-live="polite">
        {groups.map((g) => (
          <div key={g.day}>
            <div className={s.divider}><span>{g.day}</span></div>
            {g.items.map((m) => (
              <div key={m.id} className={`${s.bubbleRow} ${m.direction === "inbound" ? "" : s.mine}`}>
                <div className={`${s.bubble} ${m.direction === "inbound" ? s.theirs : m.direction === "note" ? s.note : s.out}`}>
                  {m.direction === "note" && <span className={s.noteTag}>Private note</span>}
                  <p>{m.body}</p>
                  <span className={s.meta}>
                    {new Date(m.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                    {m.direction === "outbound" && delivery(m.deliveryState) && ` · ${delivery(m.deliveryState)}`}
                    {m.retry && <> · <button type="button" className={ui.linkBtn} style={{ font: "inherit", color: "inherit" }} disabled={sending} onClick={() => void send(m.retry!.body, m.retry!.channel, m.id)}>Failed — retry</button></>}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className={s.composer}>
        {err && <div role="alert" className={ui.errorNote}>{err}</div>}
        {info && <div role="status" className={ui.infoNote}>{info}</div>}
        <div className={s.channels} role="radiogroup" aria-label="Send as">
          {channels.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={channel === c} className={s.chip} onClick={() => setChannel(c)}>
              {c === "email" ? "Email" : c === "whatsapp" ? "WhatsApp" : "Note"}
            </button>
          ))}
        </div>
        <textarea id="reply-box" className={ui.textarea} rows={4} value={composerText} onChange={(e) => setComposerText(e.target.value)}
          aria-label={channel === "note" ? "Private note" : "Your reply"}
          placeholder={channel === "note" ? "Only you and your team can see this" : `Write to ${first}, or build a quote on the right →`} />
        <div className={s.composerFoot}>
          {channel === "email" && <span className="muted">Replies are sent from your business email</span>}
          {!email && !wa && contact && <span className="muted">We can&apos;t tell if this is an email or a phone number. You can still add notes.</span>}
          <span className="spacer" />
          <Button variant="secondary" onClick={() => void markReplied()} disabled={enquiry.status === "replied"}>Mark as replied</Button>
          <Button onClick={() => void send(composerText, channel)} disabled={sending || !composerText.trim()}>{sending ? "Sending…" : channel === "note" ? "Save note" : "Send"}</Button>
        </div>
        {projectName && <span className={ui.srOnly}>Replying for {projectName}</span>}
      </div>
    </>
  );
}

function QuotePanel({ products, currency, name, open, setOpen, onUse }: {
  products: Product[]; currency: string; name?: string; open: boolean; setOpen: (b: boolean) => void; onUse: (text: string) => void;
}) {
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(1);
  const [extra, setExtra] = useState("");
  const [extraLabel, setExtraLabel] = useState("");
  const [lead, setLead] = useState<string>("1 week");
  const product = products.find((p) => p.id === productId) ?? null;
  const extraMinor = extra.trim() ? parseMajor(extra) : 0n;
  const extraBad = extraMinor === null;
  const unit = product ? BigInt(product.priceMinor) + (extraMinor ?? 0n) : 0n;
  const total = unit * BigInt(qty);
  const cur = product?.currency ?? currency;

  function build() {
    if (!product) return;
    const lines = [
      `Hi ${firstName(name)}, thanks for getting in touch. Here is your quote:`,
      "",
      `${qty} × ${product.name} at ${formatMoney(product.priceMinor, cur)} each`,
      ...(extraMinor && extraMinor > 0n ? [`+ ${formatMoney(extraMinor.toString(), cur)} per item${extraLabel.trim() ? ` for ${extraLabel.trim()}` : ""}`] : []),
      `Total: ${formatMoney(total.toString(), cur)}`,
      `Ready in ${lead}.`,
      "",
      "Let me know if you'd like to go ahead.",
    ];
    onUse(lines.join("\n"));
  }

  return (
    <aside className={s.quote} aria-label="Quick quote">
      <button type="button" className={s.quoteToggle} aria-expanded={open} aria-controls="quote-body" onClick={() => setOpen(!open)}>
        Quick quote <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      <div id="quote-body" className={`${s.quoteBody} ${open ? s.quoteOpen : ""}`}>
        <h3 className={s.quoteTitle}>Quick quote</h3>
        {products.length === 0 ? <p className="muted">Publish a product to build quotes from it.</p> : (
          <>
            <label className={ui.label}>Product
              <select className={ui.select} value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">Choose a product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatMoney(p.priceMinor, p.currency)}</option>)}
              </select>
            </label>
            <div className={ui.label}>
              <span id="qty-l">Quantity</span>
              <div className={s.stepper} role="group" aria-labelledby="qty-l">
                <button type="button" aria-label="One fewer" onClick={() => setQty((n) => Math.max(1, n - 1))}>−</button>
                <output aria-live="polite">{qty}</output>
                <button type="button" aria-label="One more" onClick={() => setQty((n) => Math.min(9999, n + 1))}>+</button>
              </div>
            </div>
            <label className={ui.label}>Extra per item (optional)
              <input className={ui.searchInput} style={{ width: "100%", height: 36 }} inputMode="decimal" placeholder="0.00" value={extra} onChange={(e) => setExtra(e.target.value)} aria-invalid={extraBad} />
              {extraBad && <span style={{ color: "var(--critical-text)", fontWeight: 400 }}>Enter an amount like 10 or 12.50.</span>}
            </label>
            <label className={ui.label}>Label for the extra
              <input className={ui.searchInput} style={{ width: "100%", height: 36 }} placeholder="e.g. custom colour" value={extraLabel} onChange={(e) => setExtraLabel(e.target.value)} />
            </label>
            <label className={ui.label}>Ready in
              <select className={ui.select} value={lead} onChange={(e) => setLead(e.target.value)}>
                {LEADS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <div className={s.total}><span>Line total</span><strong>{product && !extraBad ? formatMoney(total.toString(), cur) : "—"}</strong></div>
            <Button variant="secondary" onClick={build} disabled={!product || extraBad}>Add quote to reply</Button>
            <span className="muted" style={{ fontSize: 12 }}>Fills in a reply you can edit.</span>
          </>
        )}
      </div>
    </aside>
  );
}
