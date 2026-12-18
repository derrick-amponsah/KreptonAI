"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { ApiError, api } from "@/lib/api";
import { currencyInfo, formatMoney, parseMajor } from "@/lib/currency";
import { useWorkspace } from "@/lib/workspace";
import { Dialog, ErrorNote, GateCard, SkeletonRows, errMsg } from "../_commerce/Dialog";
import ui from "../_commerce/ui.module.css";
import { firstName, initials, mailtoLink, shortDate, whatsappLink, whatsappNumber } from "./_lib/contact";
import { TYPE_LABEL, TYPE_TONE, deriveCustomers, type ContractCustomer, type EnquiryRow, type OrderRow, type Person } from "./_lib/derive";
import s from "./customers.module.css";

type Segment = "all" | "regular" | "new" | "lead" | "quiet";
const DAY = 86_400_000;
const ORDER_STATUS = (o: OrderRow) => o.fulfilmentState === "cancelled" ? "Cancelled" : o.paymentState === "pending" ? "Waiting for payment" : o.paymentState === "failed" ? "Not paid" : o.fulfilmentState === "fulfilled" ? "Fulfilled" : o.fulfilmentState === "in_progress" ? "In progress" : "To fulfil";

export default function CustomersPage() {
  return (
    <AppShell active="Customers" width={1280}>
      <CustomersContent />
    </AppShell>
  );
}

function CustomersContent() {
  const { project, loading } = useWorkspace();
  if (loading) return <><div className={ui.titles}><h1 style={{ margin: 0 }}>Customers</h1></div><section className={`card ${ui.tableCard}`}><SkeletonRows /></section></>;
  if (!project) {
    return (
      <>
        <div className={ui.titles}><h1 style={{ margin: 0 }}>Customers</h1></div>
        <GateCard icon="/commerce/products-44.svg" title="Start a project first" body="Customers appear here once people order from you or send a message."
          action={<Link href="/welcome" className={ui.linkBtn}>Choose what to launch</Link>} />
      </>
    );
  }
  return <Customers projectId={project.id} shopName={project.name} />;
}

function Customers({ projectId, shopName }: { projectId: string; shopName: string }) {
  const { currency } = useWorkspace();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [noFinance, setNoFinance] = useState(false);
  const [error, setError] = useState("");
  const [segment, setSegment] = useState<Segment>("all");
  const [q, setQ] = useState("");
  const [selKey, setSelKey] = useState<string | null>(null);
  const [wantKey, setWantKey] = useState<string | null>(null);
  const [discounts, setDiscounts] = useState<"unknown" | "yes" | "no">("unknown");
  const [discountFor, setDiscountFor] = useState<Person | null>(null);

  const load = useCallback(async () => {
    setError(""); setNoFinance(false);
    let orders: OrderRow[] = [];
    let enquiries: EnquiryRow[] = [];
    let contract: ContractCustomer[] | null = null;
    let failures = 0;
    await Promise.all([
      api<OrderRow[]>(`/projects/${projectId}/orders`).then((o) => { orders = o; }).catch((e) => { if (e instanceof ApiError && e.status === 403) setNoFinance(true); else if (!(e instanceof ApiError && e.status === 404)) failures++; }),
      api<EnquiryRow[]>(`/projects/${projectId}/enquiries`).then((e) => { enquiries = e; }).catch(() => { failures++; }),
      // CONTRACT: customers.list
      api<ContractCustomer[]>(`/projects/${projectId}/customers`).then((c) => { if (Array.isArray(c)) contract = c; }).catch(() => { /* derived below */ }),
    ]);
    if (failures >= 2) setError("We couldn't load your customers.");
    setPeople(deriveCustomers(orders, enquiries, contract, currency));
  }, [projectId, currency]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setWantKey(new URLSearchParams(window.location.search).get("c")); }, []);
  useEffect(() => {
    // CONTRACT: discounts.create (probed with its list endpoint)
    api(`/projects/${projectId}/discounts`).then(() => setDiscounts("yes")).catch(() => setDiscounts("no"));
  }, [projectId]);
  useEffect(() => {
    if (!wantKey || !people) return;
    const hit = people.find((p) => p.aliases.has(wantKey) || p.key === wantKey);
    if (hit) setSelKey(hit.key);
  }, [wantKey, people]);

  const now = Date.now();
  const stats = useMemo(() => {
    const all = people ?? [];
    const total = all.reduce((n, p) => n + (p.currency === currency ? p.spentMinor : 0n), 0n);
    const regulars = all.filter((p) => p.orderCount >= 3);
    const regSpent = regulars.reduce((n, p) => n + (p.currency === currency ? p.spentMinor : 0n), 0n);
    const newNow = all.filter((p) => now - new Date(p.firstSeen).getTime() <= 30 * DAY);
    const newPrev = all.filter((p) => { const a = now - new Date(p.firstSeen).getTime(); return a > 30 * DAY && a <= 60 * DAY; });
    const leads = all.filter((p) => p.orderCount === 0);
    const quiet = all.filter((p) => p.lastOrderAt && now - new Date(p.lastOrderAt).getTime() > 90 * DAY);
    return { regulars, share: total > 0n ? Number((regSpent * 100n) / total) : null, newNow, newPrev, leads, waiting: leads.filter((p) => p.unreplied > 0).length, quiet };
  }, [people, currency, now]);

  const segmentList = useMemo(() => {
    const all = people ?? [];
    return segment === "regular" ? stats.regulars : segment === "new" ? stats.newNow : segment === "lead" ? stats.leads : segment === "quiet" ? stats.quiet : all;
  }, [people, segment, stats]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return segmentList;
    const digits = needle.replace(/\D/g, "");
    return segmentList.filter((p) => [p.name, p.email, p.city, p.phone].some((v) => v.toLowerCase().includes(needle)) || (digits.length > 2 && p.phone.replace(/\D/g, "").includes(digits)));
  }, [segmentList, q]);
  const selected = (people ?? []).find((p) => p.key === selKey) ?? null;

  const newDiff = stats.newNow.length - stats.newPrev.length;
  const tiles: { id: Segment; title: string; count: number; note: string }[] = [
    { id: "regular", title: "Regulars · 3+ orders", count: stats.regulars.length, note: stats.share === null ? "No sales yet" : `${stats.share}% of your sales` },
    { id: "new", title: "New this month", count: stats.newNow.length, note: stats.newPrev.length || stats.newNow.length ? `${newDiff > 0 ? "+" : ""}${newDiff} vs last month` : "Nobody new yet" },
    { id: "lead", title: "Leads", count: stats.leads.length, note: stats.waiting ? `${stats.waiting} waiting for a reply` : "Nobody waiting" },
    { id: "quiet", title: "Quiet for 90+ days", count: stats.quiet.length, note: "Worth a hello" },
  ];

  return (
    <>
      <div className={s.head}>
        <div className={ui.titles}>
          <span className="eyebrow">{people ? `${people.length} customer${people.length === 1 ? "" : "s"} · ${stats.newNow.length} new this month` : "Customers"}</span>
          <h1 style={{ margin: 0 }}>Customers</h1>
          <p className="muted" style={{ margin: 0 }}>Customer details are only visible to people with access to this site.</p>
        </div>
        <div className={ui.headerActions}>
          <MessageButton person={selected} people={people ?? []} projectId={projectId} shopName={shopName} label="Send a message" variant="primary" />
        </div>
      </div>

      {error && <ErrorNote onRetry={() => { setPeople(null); void load(); }}>{error}</ErrorNote>}
      {noFinance && <div className={ui.infoNote} role="note">You don&apos;t have access to orders, so only people who messaged you are shown. Ask the site owner for access to see order history.</div>}

      {people === null ? <section className={`card ${ui.tableCard}`}><SkeletonRows rows={6} /></section> : people.length === 0 ? (
        <GateCard icon="/commerce/products-44.svg" title="No customers yet" body="When someone orders from your site or sends a message through the contact form, they show up here with their history."
          action={<Link href="/messages" className={ui.linkBtn}>Go to messages</Link>} />
      ) : (
        <>
          <div className={s.tiles} role="group" aria-label="Customer groups">
            {tiles.map((t) => (
              <button key={t.id} type="button" className={s.tile} aria-pressed={segment === t.id} onClick={() => setSegment(segment === t.id ? "all" : t.id)}>
                <span className={s.tileTitle}>{t.title}</span>
                <strong className={s.tileCount}>{t.count}</strong>
                <span className="muted">{t.note}</span>
              </button>
            ))}
          </div>

          <div className={`${s.layout} ${selected ? s.hasSel : ""}`}>
            <section className={`card ${ui.tableCard}`} aria-label="Customer list">
              <div className={ui.toolbar}>
                <input className={ui.searchInput} style={{ width: 280 }} type="search" placeholder="Name, phone, email or area" aria-label="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
                {segment !== "all" && <button type="button" className={ui.linkBtn} onClick={() => setSegment("all")}>Show everyone</button>}
              </div>
              {shown.length === 0 ? <div className={ui.tableEmpty}><strong>No one matches</strong><span className="muted">Try a different search or group.</span></div> : (
                <div className={ui.scroll}>
                  <table className={`table ${ui.dataTable}`}>
                    <thead><tr><th>Customer</th><th>Type</th><th>Orders</th><th>Spent</th><th>Last order</th></tr></thead>
                    <tbody>
                      {shown.map((p) => (
                        <tr key={p.key} tabIndex={0} aria-current={p.key === selKey ? "true" : undefined} className={`${s.row} ${p.key === selKey ? s.rowSel : ""}`}
                          onClick={() => setSelKey(p.key)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelKey(p.key); } }}>
                          <td>
                            <span className={s.who}>
                              <span className={s.avatar} aria-hidden="true">{initials(p.name)}</span>
                              <span className={s.whoText}><span className={ui.strong}>{p.name}</span><span className="muted">{p.city || "No area yet"}</span></span>
                            </span>
                          </td>
                          <td><Badge tone={TYPE_TONE[p.type]}>{TYPE_LABEL[p.type]}</Badge></td>
                          <td>{p.orderCount}</td>
                          <td>{p.orderCount ? formatMoney(p.spentMinor.toString(), p.currency) : "—"}</td>
                          <td>{p.lastOrderAt ? shortDate(p.lastOrderAt) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <aside className={s.detail} aria-label="Customer details">
              {selected ? (
                <Detail key={selected.key} person={selected} projectId={projectId} shopName={shopName} discounts={discounts} onClose={() => setSelKey(null)} onDiscount={() => setDiscountFor(selected)} />
              ) : (
                <div className={`card ${s.detailEmpty}`}><strong>Select a customer</strong><span className="muted">Their orders, messages and notes show here.</span></div>
              )}
            </aside>
          </div>
        </>
      )}

      {discountFor && <DiscountDialog person={discountFor} projectId={projectId} shopName={shopName} currency={currency} onClose={() => setDiscountFor(null)} onUnavailable={() => setDiscounts("no")} />}
    </>
  );
}

function MessageButton({ person, people, projectId, shopName, label, variant }: { person: Person | null; people: Person[]; projectId: string; shopName: string; label: string; variant: "primary" | "secondary" }) {
  const [open, setOpen] = useState(false);
  const reachable = people.filter((p) => p.email || whatsappNumber(p.phone));
  const none = !person && reachable.length === 0;
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)} disabled={none} title={none ? "No customers with an email or phone number yet" : undefined}>{label}</Button>
      {open && <MessageDialog start={person} people={reachable} projectId={projectId} shopName={shopName} onClose={() => setOpen(false)} />}
    </>
  );
}

function MessageDialog({ start, people, projectId, shopName, onClose }: { start: Person | null; people: Person[]; projectId: string; shopName: string; onClose: () => void }) {
  const [key, setKey] = useState(start && (start.email || whatsappNumber(start.phone)) ? start.key : "");
  const person = people.find((p) => p.key === key) ?? (start && start.key === key ? start : null);
  const wa = person ? whatsappNumber(person.phone) : null;
  const [channel, setChannel] = useState<"email" | "whatsapp">(wa ? "whatsapp" : "email");
  const [text, setText] = useState(start ? `Hi ${firstName(start.name)}, it's ${shopName}. ` : "");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  function pick(k: string) {
    const p = people.find((x) => x.key === k) ?? null;
    setKey(k); setErr("");
    if (p) {
      setChannel(whatsappNumber(p.phone) ? "whatsapp" : "email");
      setText((t) => (t.trim() === "" || /^Hi .*, it's .*\. $/.test(t) ? `Hi ${firstName(p.name)}, it's ${shopName}. ` : t));
    }
  }
  const canEmail = !!person?.email;
  const canWa = !!wa;

  async function send() {
    if (!person) { setErr("Choose who to message."); return; }
    const body = text.trim();
    if (!body) { setErr("Write a message first."); return; }
    if (channel === "email" && !canEmail) { setErr("We have no email address for this customer. Use WhatsApp instead."); return; }
    if (channel === "whatsapp" && !canWa) { setErr("We have no phone number for this customer. Use email instead."); return; }
    setErr(""); setSending(true);
    // Open the tab now, inside the click, so the browser doesn't block it after the request.
    const tab = channel === "whatsapp" ? window.open("", "_blank") : null;
    try {
      let url: string | undefined;
      if (person.recordId) {
        // CONTRACT: customers.message
        const r = await api<{ whatsappUrl?: string }>(`/projects/${projectId}/customers/${person.recordId}/messages`, { method: "POST", body: JSON.stringify({ body, channel }) });
        url = r.whatsappUrl;
      } else if (person.enquiries[0]) {
        const r = await api<{ whatsappUrl?: string }>(`/projects/${projectId}/enquiries/${person.enquiries[0].id}/messages`, { method: "POST", body: JSON.stringify({ body, channel }) });
        url = r.whatsappUrl;
      } else {
        throw new Error("This customer isn't saved yet, so we can't message them from here.");
      }
      if (channel === "whatsapp") {
        const target = url ?? whatsappLink(wa!, body);
        if (tab) tab.location.href = target; else window.open(target, "_blank", "noopener,noreferrer");
        setDone("WhatsApp is open with your message ready. Press send there to finish.");
      } else {
        setDone(`Sent to ${person.email}. Replies will go to your business email.`);
      }
    } catch (e) {
      tab?.close();
      setErr(errMsg(e, "We couldn't send that. Check your connection and try again."));
    } finally { setSending(false); }
  }

  return (
    <Dialog title={done ? "Message sent" : "Send a message"} width={520} onClose={onClose}
      footer={done
        ? <Button onClick={onClose}>Done</Button>
        : <><Button variant="secondary" onClick={onClose} disabled={sending}>Cancel</Button><Button onClick={() => void send()} disabled={sending || !person || !text.trim()}>{sending ? "Sending…" : channel === "whatsapp" ? "Open WhatsApp" : "Send email"}</Button></>}>
      {done ? <div className={ui.successNote} role="status">{done}</div> : (
        <div className="stack" style={{ display: "grid", gap: 12 }}>
          <label className={s.fieldLabel} style={{ display: "grid", gap: 4 }}>
            To
            <select className={ui.searchInput} style={{ width: "100%", height: 40 }} value={key} onChange={(e) => pick(e.target.value)} aria-label="Customer">
              <option value="" disabled>Choose a customer</option>
              {people.map((p) => <option key={p.key} value={p.key}>{p.name}{p.email ? ` · ${p.email}` : p.phone ? ` · ${p.phone}` : ""}</option>)}
            </select>
          </label>
          <div role="radiogroup" aria-label="Send by" style={{ display: "flex", gap: 8 }}>
            <button type="button" role="radio" aria-checked={channel === "email"} className={s.chip} onClick={() => setChannel("email")} disabled={!!person && !canEmail}>Email</button>
            <button type="button" role="radio" aria-checked={channel === "whatsapp"} className={s.chip} onClick={() => setChannel("whatsapp")} disabled={!!person && !canWa}>WhatsApp</button>
          </div>
          <textarea className={ui.textarea} rows={5} value={text} onChange={(e) => setText(e.target.value)} aria-label="Your message" maxLength={4000} autoFocus />
          {err && <div role="alert" className={ui.errorNote}>{err}</div>}
        </div>
      )}
    </Dialog>
  );
}

function Detail({ person: p, projectId, shopName, discounts, onClose, onDiscount }: {
  person: Person; projectId: string; shopName: string; discounts: "unknown" | "yes" | "no"; onClose: () => void; onDiscount: () => void;
}) {
  const storeKey = `krepton.customer-notes.${projectId}.${p.key}`;
  const [notes, setNotes] = useState(p.notes);
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (p.recordId) return;
    try { const v = localStorage.getItem(storeKey); if (v) setNotes(v); } catch { /* ignore */ }
  }, [p.recordId, storeKey]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && window.matchMedia("(max-width: 900px)").matches) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save() {
    setSaving(true); setSaved("");
    try {
      if (p.recordId) {
        // CONTRACT: customers.update
        await api(`/projects/${projectId}/customers/${p.recordId}`, { method: "PATCH", body: JSON.stringify({ notes }) });
        setSaved("Saved");
        return;
      }
      throw new Error("local");
    } catch {
      try { localStorage.setItem(storeKey, notes); setSaved("Saved on this device only"); } catch { setSaved("We couldn't save your notes."); }
    } finally { setSaving(false); }
  }

  return (
    <div className={`card ${s.detailCard}`}>
      <button type="button" className={`${ui.iconBtn} ${s.closeBtn}`} onClick={onClose} aria-label="Close customer details"><span aria-hidden="true">×</span></button>
      <div className={s.profile}>
        <span className={s.bigAvatar} aria-hidden="true">{initials(p.name)}</span>
        <h2 className={s.pname}>{p.name}</h2>
        <span className="muted">{p.city || "No area yet"}</span>
        <Badge tone={TYPE_TONE[p.type]}>{TYPE_LABEL[p.type]}</Badge>
      </div>

      <div className={s.stats}>
        <div><span className="muted">Orders</span><strong>{p.orderCount}</strong></div>
        <div><span className="muted">Spent</span><strong>{p.orderCount ? formatMoney(p.spentMinor.toString(), p.currency) : "—"}</strong></div>
        <div><span className="muted">Average order</span><strong>{p.orderCount ? formatMoney(p.avgMinor.toString(), p.currency) : "—"}</strong></div>
      </div>

      <dl className={ui.dl}>
        <dt>Favourite</dt><dd>{p.favourite || "Nothing bought yet"}</dd>
        <dt>Last order</dt><dd>{p.lastOrderAt ? shortDate(p.lastOrderAt) : "No orders yet"}</dd>
        {p.phone && <><dt>Phone</dt><dd>{p.phone}</dd></>}
        {p.email && <><dt>Email</dt><dd>{p.email}</dd></>}
      </dl>

      <div className={s.actions}>
        <MessageButton person={p} people={[p]} projectId={projectId} shopName={shopName} label="Message" variant="primary" />
        <Button variant="secondary" onClick={onDiscount} disabled={discounts === "no"}>Send a discount</Button>
      </div>
      {discounts === "no" && <p className="muted" style={{ margin: 0, fontSize: 12 }}>Discounts aren&apos;t available yet. They&apos;ll turn on here as soon as they&apos;re ready.</p>}

      <section className={s.section}>
        <h3>Recent orders</h3>
        {p.orders.length === 0 ? <p className="muted">No orders yet.</p> : (
          <ul className={s.plain}>
            {p.orders.slice(0, 5).map((o) => (
              <li key={o.id}>
                <span><strong>{o.reference}</strong><br /><span className="muted">{shortDate(o.createdAt)} · {ORDER_STATUS(o)}</span></span>
                <span>{formatMoney(o.totalMinor, o.currency)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={s.section}>
        <h3>Messages</h3>
        {p.enquiries.length === 0 ? <p className="muted">No messages yet.</p> : (
          <ul className={s.plain}>
            {p.enquiries.slice(0, 5).map((e) => (
              <li key={e.id}>
                <Link href={`/messages?e=${e.id}`} className={s.msgLink}>{(e.payloadJson?.message ?? "").replace(/\s+/g, " ").slice(0, 60) || "No message"}</Link>
                <span className="muted">{shortDate(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={s.section}>
        <label htmlFor="cust-notes"><h3>Your notes</h3></label>
        <textarea id="cust-notes" className={ui.textarea} rows={4} value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(""); }} placeholder="Sizes, favourite colours, delivery tips" />
        <div className={s.saveRow}>
          <Button variant="secondary" onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save notes"}</Button>
          <span role="status" className="muted">{saved || (p.recordId ? "" : "Saved on this device only")}</span>
        </div>
      </section>
    </div>
  );
}

function DiscountDialog({ person, projectId, shopName, currency, onClose, onUnavailable }: {
  person: Person; projectId: string; shopName: string; currency: string; onClose: () => void; onUnavailable: () => void;
}) {
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("10");
  const [code, setCode] = useState("WELCOME10");
  const [codeTouched, setCodeTouched] = useState(false);
  const [ends, setEnds] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [made, setMade] = useState<string | null>(null);

  const pct = Number(value);
  const minor = kind === "fixed" ? parseMajor(value) : null;
  const valid = kind === "percent" ? Number.isFinite(pct) && pct > 0 && pct <= 100 : minor !== null && minor > 0n;
  const suggest = (k: "percent" | "fixed", v: string) => `WELCOME${(k === "percent" ? v : v.split(".")[0]!).replace(/\D/g, "")}`;
  const upCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const offer = kind === "percent" ? `${pct}% off` : `${formatMoney((minor ?? 0n).toString(), currency)} off`;

  async function create() {
    setBusy(true); setErr("");
    try {
      // CONTRACT: discounts.create
      await api(`/projects/${projectId}/discounts`, {
        method: "POST",
        body: JSON.stringify({ code: upCode, kind, ...(kind === "percent" ? { percentBp: Math.round(pct * 100) } : { amountMinor: minor!.toString() }), ...(ends ? { endsAt: new Date(`${ends}T23:59:59`).toISOString() } : {}) }),
      });
      setMade(upCode);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status >= 500)) { onUnavailable(); setErr("Discounts aren't available yet."); }
      else setErr(errMsg(e, "We couldn't create that discount."));
    } finally { setBusy(false); }
  }

  const text = made ? `Hi ${firstName(person.name)}, here's ${offer} your next order at ${shopName}. Use code ${made} at checkout.${ends ? ` It works until ${shortDate(ends)}.` : ""}` : "";
  const wa = whatsappNumber(person.phone);

  return (
    <Dialog title="Send a discount" description={`For ${person.name}`} onClose={onClose}
      footer={made ? (
        <>
          <Button variant="secondary" onClick={onClose}>Done</Button>
          {wa && <a className={`${s.linkBtn} ${s.primary}`} href={whatsappLink(wa, text)} target="_blank" rel="noopener noreferrer">Open WhatsApp<span className={ui.srOnly}> (opens in a new tab)</span></a>}
          {person.email && <a className={`${s.linkBtn} ${wa ? s.secondary : s.primary}`} href={mailtoLink(person.email, `${offer} at ${shopName}`, text)}>Send by email</a>}
        </>
      ) : (
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void create()} disabled={!valid || !upCode || busy}>{busy ? "Creating…" : "Create discount"}</Button>
        </>
      )}>
      {made ? (
        <>
          <div className={ui.successNote} role="status">Code {made} is ready. Here is a message you can send.</div>
          <textarea className={ui.textarea} rows={4} readOnly aria-label="Message to send" value={text} />
        </>
      ) : (
        <>
          {err && <div role="alert" className={ui.errorNote}>{err}</div>}
          <label className={ui.label}>Type
            <select className={ui.select} value={kind} onChange={(e) => { const k = e.target.value as "percent" | "fixed"; setKind(k); setValue(k === "percent" ? "10" : "20"); if (!codeTouched) setCode(suggest(k, k === "percent" ? "10" : "20")); }}>
              <option value="percent">Percent off</option>
              <option value="fixed">Amount off ({currencyInfo(currency).symbol})</option>
            </select>
          </label>
          <label className={ui.label}>{kind === "percent" ? "Percent" : `Amount (${currencyInfo(currency).symbol})`}
            <input className={ui.searchInput} style={{ width: "100%", height: 36 }} inputMode="decimal" value={value} aria-invalid={!valid}
              onChange={(e) => { setValue(e.target.value); if (!codeTouched) setCode(suggest(kind, e.target.value)); }} />
          </label>
          <label className={ui.label}>Code
            <input className={ui.searchInput} style={{ width: "100%", height: 36, textTransform: "uppercase" }} value={code} onChange={(e) => { setCode(e.target.value); setCodeTouched(true); }} />
          </label>
          <label className={ui.label}>Ends on (optional)
            <input className={ui.searchInput} style={{ width: "100%", height: 36 }} type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
          </label>
        </>
      )}
    </Dialog>
  );
}
