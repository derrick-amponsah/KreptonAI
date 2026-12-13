"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { api, ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/currency";
import { initials, useWorkspace } from "@/lib/workspace";
import { downloadCsv, minorToCedis } from "../_commerce/csv";
import { Dialog, ErrorNote, GateCard, SkeletonRows, errMsg } from "../_commerce/Dialog";
import ui from "../_commerce/ui.module.css";
import s from "./orders.module.css";

type PaymentState = "pending" | "paid" | "failed";
type FulfilmentState = "new" | "in_progress" | "fulfilled" | "cancelled";
type Shopper = { name?: string; phone?: string; email?: string; address?: string };
type Item = { id: string; nameSnapshot: string; unitPriceMinor: string; quantity: number };
type Order = {
  id: string;
  reference: string;
  createdAt: string;
  shopperJson: Shopper;
  currency: string;
  subtotalMinor: string;
  deliveryMinor: string;
  taxMinor: string;
  discountMinor?: string;
  totalMinor: string;
  paymentState: PaymentState;
  fulfilmentState: FulfilmentState;
  items: Item[];
  attempts?: { providerReference: string; state: string; refundState: string | null }[];
};
type Tone = "success" | "warning" | "critical" | "neutral" | "info";
type Product = { id: string; name: string; priceMinor: string; currency: string; state: string; stock: number | null; availability?: string };

const TABS = [["all", "All"], ["ship", "To ship"], ["pending", "Pending payment"], ["fulfilled", "Fulfilled"], ["cancelled", "Cancelled"]] as const;
type Tab = (typeof TABS)[number][0];
const DATES = [["today", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["all", "All time"]] as const;
type DateKey = (typeof DATES)[number][0];

const PAY: Record<PaymentState, [string, Tone]> = { paid: ["Paid", "success"], pending: ["Pending", "warning"], failed: ["Unsuccessful", "critical"] };
const DELIVERY: Record<FulfilmentState, [string, Tone]> = { new: ["New", "warning"], in_progress: ["In progress", "info"], fulfilled: ["Fulfilled", "success"], cancelled: ["Cancelled", "neutral"] };

const toShip = (o: Order) => o.paymentState === "paid" && (o.fulfilmentState === "new" || o.fulfilmentState === "in_progress");
const inTab = (o: Order, tab: Tab) =>
  tab === "all" ? true : tab === "ship" ? toShip(o) : tab === "pending" ? o.paymentState === "pending" : tab === "fulfilled" ? o.fulfilmentState === "fulfilled" : o.fulfilmentState === "cancelled";

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return `Yesterday, ${time}`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}
const area = (sh?: Shopper) => {
  const parts = (sh?.address ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1]! : "";
};
const units = (o: Order) => o.items.reduce((a, i) => a + i.quantity, 0);
/** Digits for wa.me: Ghana numbers typed as 024… become 233 24… */
function waDigits(phone: string) {
  const d = phone.replace(/\D/g, "");
  return d.startsWith("0") ? `233${d.slice(1)}` : d;
}
const code = (ref: string) => `#${ref.replace(/^KR-/, "")}`;

export default function OrdersPage() {
  return (
    <AppShell active="Orders" width={1100}>
      <Suspense fallback={<SkeletonRows rows={5} />}>
        <OrdersContent />
      </Suspense>
    </AppShell>
  );
}

function Header({ count, onExport, canExport, onCreate }: { count?: number; onExport?: () => void; canExport?: boolean; onCreate?: () => void }) {
  return (
    <div className={ui.header}>
      <div className={ui.titles}>
        <p className="eyebrow">{count === undefined ? "Orders" : `${count} ${count === 1 ? "order" : "orders"} all time`}</p>
        <h1 className={s.h1}>Orders</h1>
      </div>
      <div className={ui.headerActions}>
        <Button variant="secondary" onClick={onExport} disabled={!canExport} title={canExport ? "Download these orders as a CSV file" : "No orders to export"}>Export</Button>
        <Button onClick={onCreate} disabled={!onCreate}>Create order</Button>
      </div>
    </div>
  );
}

function OrdersContent() {
  const { project, loading } = useWorkspace();
  if (loading) return <><Header /><section className={`card ${ui.tableCard}`}><SkeletonRows /></section></>;
  if (!project) {
    return (
      <>
        <Header />
        <GateCard icon="/commerce/products-44.svg" title="Start a project first" body="Orders come from a site with a store. Choose what to launch to get started."
          action={<Link href="/welcome" className={ui.linkBtn}>Choose what to launch</Link>} />
      </>
    );
  }
  if (project.type !== "store") {
    return (
      <>
        <Header />
        <GateCard icon="/commerce/products-44.svg" title={`${project.name} doesn't take orders`}
          body="Orders and mobile money payments come with a site with a store. Start a store project to sell from your site."
          action={<Link href="/welcome" className={ui.linkBtn}>Add a store</Link>} />
      </>
    );
  }
  return <OrdersList projectId={project.id} />;
}

type Progress = { done: number; total: number; label: string } | null;

function OrdersList({ projectId }: { projectId: string }) {
  const params = useSearchParams();
  const { currency } = useWorkspace();
  const [tab, setTab] = useState<Tab>(params.get("tab") === "ship" ? "ship" : "all");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const [q, setQ] = useState("");
  const [date, setDate] = useState<DateKey>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<Progress>(null);
  const [bulkError, setBulkError] = useState("");
  const [creating, setCreating] = useState(false);
  const [printing, setPrinting] = useState<Order[] | null>(null);
  const bulkSupported = useRef(true);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) { setOrders(null); setError(""); setDenied(false); }
    try {
      setOrders(await api<Order[]>(`/projects/${projectId}/orders`));
      setError(""); setDenied(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setDenied(true);
      setError(errMsg(e, "We couldn't load your orders."));
      if (!quiet) setOrders([]);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  // Pending payments update on their own: refresh quietly while any are on screen.
  const hasPending = !!orders?.some((o) => o.paymentState === "pending");
  useEffect(() => {
    if (!hasPending) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 30_000);
    return () => clearInterval(t);
  }, [hasPending, load]);

  const all = orders ?? [];
  const shipCount = all.filter(toShip).length;

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/^#/, "");
    const since = date === "all" ? 0 : date === "today" ? new Date(new Date().setHours(0, 0, 0, 0)).getTime() : Date.now() - Number(date) * 86_400_000;
    return all.filter((o) =>
      inTab(o, tab) &&
      new Date(o.createdAt).getTime() >= since &&
      (!term || o.reference.toLowerCase().includes(term) || (o.shopperJson?.name ?? "").toLowerCase().includes(term) || (o.shopperJson?.phone ?? "").replace(/\s/g, "").includes(term.replace(/\s/g, ""))));
  }, [all, tab, q, date]);

  // Forget ticks for rows that are no longer on screen.
  useEffect(() => {
    setSelected((cur) => {
      const ids = new Set(rows.map((r) => r.id));
      const next = new Set([...cur].filter((id) => ids.has(id)));
      return next.size === cur.size ? cur : next;
    });
  }, [rows]);

  function exportCsv() {
    const label = TABS.find(([v]) => v === tab)![1].toLowerCase().replace(/\s+/g, "-");
    downloadCsv(`orders-${label}-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Order", "Date", "Customer", "Phone", "Email", "Items", "Subtotal", "Delivery", "Tax", "Total", "Currency", "Payment", "Delivery status"],
      ...rows.map((o) => [
        o.reference, new Date(o.createdAt).toLocaleString("en-GB"), o.shopperJson?.name ?? "", o.shopperJson?.phone ?? "", o.shopperJson?.email ?? "",
        o.items.map((i) => `${i.quantity} x ${i.nameSnapshot}`).join("; "),
        minorToCedis(o.subtotalMinor), minorToCedis(o.deliveryMinor), minorToCedis(o.taxMinor), minorToCedis(o.totalMinor), o.currency,
        PAY[o.paymentState][0], DELIVERY[o.fulfilmentState][0],
      ]),
    ]);
  }

  const replace = (o: Order) => setOrders((list) => (list ?? []).map((x) => (x.id === o.id ? { ...x, ...o, items: x.items } : x)));

  const selectedOrders = rows.filter((r) => selected.has(r.id));
  const allTicked = rows.length > 0 && selectedOrders.length === rows.length;
  const toggle = (id: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function bulk(state: "in_progress" | "fulfilled") {
    const label = state === "in_progress" ? "in progress" : "fulfilled";
    const eligible = selectedOrders.filter((o) => o.paymentState === "paid" && o.fulfilmentState !== "cancelled" && o.fulfilmentState !== "fulfilled" && o.fulfilmentState !== state);
    const skipped = selectedOrders.length - eligible.length;
    setBulkError("");
    if (eligible.length === 0) {
      setBulkError("Only paid orders that aren't finished can be updated. Nothing to change in this selection.");
      return;
    }
    setProgress({ done: 0, total: eligible.length, label });
    const failed: string[] = [];
    let handled = false;
    if (bulkSupported.current) {
      try {
        // CONTRACT: orders.bulk
        await api(`/projects/${projectId}/orders/bulk-fulfil`, { method: "POST", body: JSON.stringify({ orderIds: eligible.map((o) => o.id), state }) });
        handled = true;
        setProgress({ done: eligible.length, total: eligible.length, label });
      } catch (e) {
        if (e instanceof ApiError && (e.status === 404 || e.status === 405)) bulkSupported.current = false;
        else if (e instanceof ApiError && e.status !== 501 && e.status < 500) { setBulkError(errMsg(e, "We couldn't update these orders.")); setProgress(null); return; }
        else bulkSupported.current = false;
      }
    }
    if (!handled) {
      let done = 0;
      for (const o of eligible) {
        try {
          const updated = await api<Order>(`/projects/${projectId}/orders/${o.id}/fulfilment`, { method: "POST", body: JSON.stringify({ state }) });
          replace({ ...o, ...updated, items: o.items });
        } catch {
          failed.push(o.reference);
        }
        done += 1;
        setProgress({ done, total: eligible.length, label });
      }
    } else {
      await load(true);
    }
    setProgress(null);
    const notes: string[] = [];
    if (failed.length) notes.push(`${failed.length} couldn't be updated (${failed.slice(0, 4).join(", ")}${failed.length > 4 ? "…" : ""}).`);
    if (skipped) notes.push(`${skipped} skipped because they're unpaid or already ${label === "in progress" ? "past that step" : "finished"}.`);
    setBulkError(notes.join(" "));
    if (!failed.length) setSelected(new Set());
  }

  function printSlips() {
    setPrinting(selectedOrders);
    // Let the slips render, then open the print dialog.
    setTimeout(() => window.print(), 60);
  }
  useEffect(() => {
    const done = () => setPrinting(null);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);

  if (denied) {
    return (
      <>
        <Header />
        <GateCard icon="/commerce/products-44.svg" title="You can't see orders" body={error || "Your role doesn't include access to orders and payments. Ask the workspace owner if you need it."} />
      </>
    );
  }

  const filtered = q.trim() !== "" || date !== "all";

  return (
    <>
      <Header count={orders ? all.length : undefined} onExport={exportCsv} canExport={rows.length > 0} onCreate={() => setCreating(true)} />
      {error && <ErrorNote onRetry={() => void load()}>{error}</ErrorNote>}
      <section className={`card ${ui.tableCard}`} aria-label="Orders">
        <div className={ui.toolbar}>
          <div role="tablist" aria-label="Order status" className={ui.tabs}>
            {TABS.map(([v, l]) => (
              <button key={v} type="button" role="tab" id={`tab-${v}`} aria-selected={tab === v} aria-controls="orders-panel" className={ui.tab} onClick={() => setTab(v)}>
                {l}{v === "ship" && shipCount > 0 && <span className={ui.count}>{shipCount}</span>}
              </button>
            ))}
          </div>
        </div>
        <div className={s.filters}>
          <label className={ui.srOnly} htmlFor="order-search">Search orders</label>
          <input id="order-search" type="search" className={`${ui.searchInput} ${s.search}`} placeholder="Search by reference, name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className={ui.srOnly} htmlFor="order-date">Date range</label>
          <select id="order-date" className={`${ui.select} ${s.dateSelect}`} value={date} onChange={(e) => setDate(e.target.value as DateKey)}>
            {DATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>

        <div id="orders-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} aria-busy={orders === null}>
          {orders === null ? <SkeletonRows rows={5} /> : rows.length === 0 ? (
            <div className={ui.tableEmpty}>
              {all.length === 0 ? (
                <>
                  <strong>No orders yet</strong>
                  <span className="muted">When shoppers check out on your store, their orders show up here.</span>
                </>
              ) : (
                <>
                  <strong>{filtered ? "No orders match" : tab === "ship" ? "Nothing to ship" : "No orders here"}</strong>
                  <span className="muted">{tab === "ship" && !filtered ? "Paid orders that still need delivery show up here." : "Try another tab or clear your search."}</span>
                  {filtered && <button type="button" className={ui.linkBtn} onClick={() => { setQ(""); setDate("all"); }}>Clear search and filters</button>}
                </>
              )}
            </div>
          ) : (
            <div className={ui.scroll}>
              <table className={`table ${ui.dataTable} ${s.table}`}>
                <thead>
                  <tr>
                    <th scope="col" className={s.colCheck}>
                      <input type="checkbox" aria-label="Select all orders on this tab" checked={allTicked}
                        onChange={() => setSelected(allTicked ? new Set() : new Set(rows.map((r) => r.id)))} />
                    </th>
                    <th scope="col">Order</th>
                    <th scope="col">Placed</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Items</th>
                    <th scope="col" className={s.right}>Total</th>
                    <th scope="col">Payment</th>
                    <th scope="col">Delivery</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => {
                    const [pl, pt] = PAY[o.paymentState];
                    const [dl, dt] = DELIVERY[o.fulfilmentState];
                    const where = area(o.shopperJson);
                    return (
                      <tr key={o.id} onClick={() => setOpenId(o.id)} data-selected={selected.has(o.id) || undefined}>
                        <td className={s.colCheck} onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" aria-label={`Select order ${code(o.reference)}`} checked={selected.has(o.id)} onChange={() => toggle(o.id)} />
                        </td>
                        <td><button type="button" className={ui.rowBtn} onClick={(e) => { e.stopPropagation(); setOpenId(o.id); }} aria-label={`Open order ${o.reference}`}>{code(o.reference)}</button></td>
                        <td>{when(o.createdAt)}</td>
                        <td>
                          <span className={s.cust}>
                            <span className={s.avatar} aria-hidden="true">{initials(o.shopperJson?.name)}</span>
                            <span className={s.custText}>
                              <span className={s.custName}>{o.shopperJson?.name || "Customer"}</span>
                              {where && <span className={s.custArea}>{where}</span>}
                            </span>
                          </span>
                        </td>
                        <td>{units(o)} {units(o) === 1 ? "item" : "items"}</td>
                        <td className={s.right}>{formatMoney(o.totalMinor, o.currency)}</td>
                        <td><Badge tone={pt}>{pl}</Badge></td>
                        <td><Badge tone={dt}>{dl}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {(selectedOrders.length > 0 || progress) && (
        <div className={s.bulkBar} role="region" aria-label="Bulk actions">
          <span className={s.bulkCount} aria-live="polite">
            {progress ? `Marking ${progress.done} of ${progress.total} as ${progress.label}…` : `${selectedOrders.length} ${selectedOrders.length === 1 ? "order" : "orders"} selected`}
          </span>
          <Button variant="secondary" size="md" onClick={() => void bulk("in_progress")} disabled={!!progress}>Mark in progress</Button>
          <Button variant="secondary" size="md" onClick={() => void bulk("fulfilled")} disabled={!!progress}>Mark fulfilled</Button>
          <Button variant="secondary" size="md" onClick={printSlips} disabled={!!progress}>Print packing slips</Button>
          <button type="button" className={s.clear} aria-label="Clear selection" onClick={() => setSelected(new Set())}><span aria-hidden="true">✕</span></button>
        </div>
      )}
      {bulkError && !progress && <ErrorNote>{bulkError}</ErrorNote>}

      {openId && <OrderDrawer projectId={projectId} orderId={openId} onClose={() => setOpenId(null)} onChanged={replace} />}
      {creating && <CreateOrder projectId={projectId} currency={currency} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); void load(); }} />}
      {printing && <PrintSheet orders={printing} />}
    </>
  );
}

/** Hidden on screen. window.print() shows only this sheet. */
function PrintSheet({ orders }: { orders: Order[] }) {
  return (
    <div className={s.printArea} aria-hidden="true">
      <style media="print">{`
        body * { visibility: hidden !important; }
        .${s.printArea}, .${s.printArea} * { visibility: visible !important; }
        .${s.printArea} { position: absolute; left: 0; top: 0; width: 100%; display: block !important; }
      `}</style>
      {orders.map((o) => (
        <section key={o.id} className={s.slip}>
          <h2>Packing slip {code(o.reference)}</h2>
          <p>{new Date(o.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · {PAY[o.paymentState][0]}</p>
          <h3>Deliver to</h3>
          <p>{o.shopperJson?.name || "Customer"}{o.shopperJson?.phone ? ` · ${o.shopperJson.phone}` : ""}</p>
          <p>{o.shopperJson?.address || "No address given. Collect or arrange with the customer."}</p>
          <table>
            <thead><tr><th>Qty</th><th>Item</th></tr></thead>
            <tbody>{o.items.map((i) => <tr key={i.id}><td>{i.quantity}</td><td>{i.nameSnapshot}</td></tr>)}</tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

function OrderDrawer({ projectId, orderId, onClose, onChanged }: { projectId: string; orderId: string; onClose: () => void; onChanged: (o: Order) => void }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "in_progress" | "fulfilled">("");
  const [actionError, setActionError] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setError("");
    try { setOrder(await api<Order>(`/projects/${projectId}/orders/${orderId}`)); }
    catch (e) { setError(errMsg(e, "We couldn't open this order.")); }
  }, [projectId, orderId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [onClose]);

  async function setState(state: "in_progress" | "fulfilled") {
    if (!order || order.paymentState !== "paid") return;
    setBusy(state); setActionError("");
    try {
      const updated = await api<Order>(`/projects/${projectId}/orders/${order.id}/fulfilment`, { method: "POST", body: JSON.stringify({ state }) });
      const next = { ...order, ...updated, items: order.items, attempts: order.attempts };
      setOrder(next);
      onChanged(next);
    } catch (e) {
      setActionError(errMsg(e, "We couldn't update this order."));
    } finally {
      setBusy("");
    }
  }

  const sh = order?.shopperJson ?? {};
  const paid = order?.paymentState === "paid";
  const done = order?.fulfilmentState === "fulfilled" || order?.fulfilmentState === "cancelled";
  const discount = order?.discountMinor ? BigInt(order.discountMinor) : 0n;
  const payRef = order?.attempts?.[0]?.providerReference;

  return (
    <div className={s.scrim} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={s.drawer} role="dialog" aria-modal="true" aria-labelledby="order-title" tabIndex={-1}>
        <div className={s.drawerHead}>
          <div className={ui.dialogTitles}>
            <h3 id="order-title">{order ? `Order ${code(order.reference)}` : "Order"}</h3>
            {order && <p className="muted">{new Date(order.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</p>}
          </div>
          {order && <span className={s.headTotal}>{formatMoney(order.totalMinor, order.currency)}</span>}
          <button type="button" className={ui.iconBtn} onClick={onClose} aria-label="Close order"><span aria-hidden="true">×</span></button>
        </div>
        <div className={s.drawerBody}>
          {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}
          {!order && !error && <SkeletonRows rows={6} />}
          {order && (
            <>
              <div className={s.badges}>
                <Badge tone={PAY[order.paymentState][1]}>{PAY[order.paymentState][0]}</Badge>
                <Badge tone={DELIVERY[order.fulfilmentState][1]}>{DELIVERY[order.fulfilmentState][0]}</Badge>
              </div>
              <section className={s.custCard} aria-labelledby="cust-h">
                <h4 id="cust-h" className={s.sectionTitle}>Customer</h4>
                <div className={s.cust}>
                  <span className={s.avatar} aria-hidden="true">{initials(sh.name)}</span>
                  <span className={s.custText}>
                    <span className={s.custName}>{sh.name || "Customer"}</span>
                    {sh.phone && (
                      <span className={s.custArea}>
                        <a href={`tel:${sh.phone}`}>{sh.phone}</a>
                        {" · "}
                        <a href={`https://wa.me/${waDigits(sh.phone)}`} target="_blank" rel="noreferrer">WhatsApp<span className={ui.srOnly}> (opens in a new tab)</span></a>
                      </span>
                    )}
                    {sh.email && <span className={s.custArea}><a href={`mailto:${sh.email}`}>{sh.email}</a></span>}
                  </span>
                </div>
                <div>
                  <p className={s.miniLabel}>Delivery address</p>
                  <p className={s.addr}>{sh.address || "No address given. Arrange pickup or delivery with the customer."}</p>
                </div>
              </section>
              <section aria-labelledby="items-h">
                <h4 id="items-h" className={s.sectionTitle}>Items</h4>
                <ul className={s.items}>
                  {order.items.map((i) => (
                    <li key={i.id} className={s.item}>
                      <span className={s.qty}>{i.quantity}×</span>
                      <span style={{ flex: 1 }}>{i.nameSnapshot}</span>
                      <span>{formatMoney(BigInt(i.unitPriceMinor) * BigInt(i.quantity), order.currency)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className={s.totals} aria-label="Totals">
                <div className={s.totalRow}><span className="muted">Subtotal</span><span>{formatMoney(order.subtotalMinor, order.currency)}</span></div>
                <div className={s.totalRow}><span className="muted">Delivery</span><span>{BigInt(order.deliveryMinor) === 0n ? "Free" : formatMoney(order.deliveryMinor, order.currency)}</span></div>
                {BigInt(order.taxMinor) > 0n && <div className={s.totalRow}><span className="muted">Tax</span><span>{formatMoney(order.taxMinor, order.currency)}</span></div>}
                {discount > 0n && <div className={s.totalRow}><span className="muted">Discount</span><span>−{formatMoney(discount, order.currency)}</span></div>}
                <div className={`${s.totalRow} ${s.grand}`}><span>Total</span><span>{formatMoney(order.totalMinor, order.currency)}</span></div>
                {payRef && <div className={s.totalRow}><span className="muted">Payment reference</span><span className={s.mono}>{payRef}</span></div>}
              </section>
              {!!order.attempts && order.attempts.length > 1 && (
                <section>
                  <h4 className={s.sectionTitle}>Payment attempts</h4>
                  <dl className={ui.dl}>
                    {order.attempts.map((a) => (
                      <div key={a.providerReference} style={{ display: "contents" }}>
                        <dt>{a.providerReference}</dt>
                        <dd>{a.state.replace(/_/g, " ")}{a.refundState && a.refundState !== "none" ? ` · refund ${a.refundState.replace(/_/g, " ")}` : ""}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </>
          )}
        </div>
        {order && !done && (
          <div className={s.drawerFoot}>
            <h4 className={s.sectionTitle}>Delivery</h4>
            {actionError && <ErrorNote>{actionError}</ErrorNote>}
            {!paid ? (
              <p className="muted">{order.paymentState === "pending"
                ? "This payment isn't confirmed yet. You can deliver the order once your provider confirms it. It updates on its own."
                : "This payment didn't go through, so there's nothing to deliver. The shopper can try again from your store."}</p>
            ) : (
              <div className={s.footActions}>
                {order.fulfilmentState === "new" && (
                  <Button variant="secondary" onClick={() => setState("in_progress")} disabled={!!busy}>{busy === "in_progress" ? "Saving…" : "Mark in progress"}</Button>
                )}
                <Button onClick={() => setState("fulfilled")} disabled={!!busy}>{busy === "fulfilled" ? "Saving…" : "Mark as delivered"}</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

type Line = { productId: string; quantity: number };

function CreateOrder({ projectId, currency, onClose, onCreated }: { projectId: string; currency: string; onClose: () => void; onCreated: () => void }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [pick, setPick] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    api<Product[]>(`/projects/${projectId}/products`)
      .then((p) => setProducts(p.filter((x) => x.state === "published")))
      .catch((e) => { setProducts([]); setError(errMsg(e, "We couldn't load your products.")); });
  }, [projectId]);

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);
  const total = lines.reduce((a, l) => a + BigInt(byId.get(l.productId)?.priceMinor ?? "0") * BigInt(l.quantity), 0n);
  const cur = products?.[0]?.currency ?? currency;
  const available = (products ?? []).filter((p) => !lines.some((l) => l.productId === p.id));

  function add() {
    if (!pick) return;
    setLines((l) => [...l, { productId: pick, quantity: 1 }]);
    setPick("");
  }
  const setQty = (id: string, qty: number) => setLines((l) => l.map((x) => (x.productId === id ? { ...x, quantity: Math.max(1, Math.min(99, Math.floor(qty) || 1)) } : x)));

  async function submit() {
    setError("");
    if (!lines.length) return setError("Add at least one product.");
    if (!name.trim()) return setError("Enter the customer's name.");
    if (phone.replace(/\D/g, "").length < 9) return setError("Enter a phone number with at least 9 digits.");
    setBusy(true);
    try {
      // CONTRACT: orders.create
      await api(`/projects/${projectId}/orders`, {
        method: "POST",
        body: JSON.stringify({ items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })), shopper: { name: name.trim(), phone: phone.trim(), ...(address.trim() ? { address: address.trim() } : {}) }, paid }),
      });
      onCreated();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 405 || e.status === 501)) setUnavailable(true);
      else setError(errMsg(e, "We couldn't create this order."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Create order" description="Record an order taken by phone, WhatsApp or in person." onClose={onClose}
      footer={unavailable ? <Button onClick={onClose}>Close</Button> : (
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={busy || products === null}>{busy ? "Creating…" : "Create order"}</Button>
        </>
      )}>
      {unavailable ? (
        <div role="alert" className={ui.infoNote}><p>Manual orders aren&apos;t available yet. Your shoppers can still order from your store, and those orders appear here.</p></div>
      ) : (
        <>
          {error && <ErrorNote>{error}</ErrorNote>}
          <section aria-labelledby="co-items">
            <h4 id="co-items" className={s.sectionTitle}>Products</h4>
            {products === null ? <SkeletonRows rows={2} /> : products.length === 0 ? (
              <p className="muted">You have no published products yet. <Link href="/products">Add a product</Link> first.</p>
            ) : (
              <>
                <div className={s.pickRow}>
                  <label className={ui.srOnly} htmlFor="co-pick">Choose a product</label>
                  <select id="co-pick" className={ui.select} value={pick} onChange={(e) => setPick(e.target.value)}>
                    <option value="">Choose a product…</option>
                    {available.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatMoney(p.priceMinor, p.currency)}</option>)}
                  </select>
                  <Button variant="secondary" onClick={add} disabled={!pick}>Add</Button>
                </div>
                {lines.length > 0 && (
                  <ul className={s.items} style={{ marginTop: 10 }}>
                    {lines.map((l) => {
                      const p = byId.get(l.productId)!;
                      return (
                        <li key={l.productId} className={s.item}>
                          <span style={{ flex: 1, minWidth: 0 }}>{p.name}</span>
                          <label className={ui.srOnly} htmlFor={`qty-${l.productId}`}>Quantity for {p.name}</label>
                          <input id={`qty-${l.productId}`} type="number" min={1} max={99} className={s.qtyInput} value={l.quantity} onChange={(e) => setQty(l.productId, Number(e.target.value))} />
                          <span className={s.lineTotal}>{formatMoney(BigInt(p.priceMinor) * BigInt(l.quantity), p.currency)}</span>
                          <button type="button" className={ui.iconBtn} aria-label={`Remove ${p.name}`} onClick={() => setLines((x) => x.filter((y) => y.productId !== l.productId))}><span aria-hidden="true">×</span></button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
            <div className={`${s.totalRow} ${s.grand}`} style={{ marginTop: 10 }} aria-live="polite"><span>Items total</span><span>{formatMoney(total, cur)}</span></div>
            <p className="muted" style={{ margin: "4px 0 0" }}>Delivery and tax are added by your shop settings.</p>
          </section>
          <section className={s.formGrid} aria-label="Customer">
            <label className={ui.label}>Customer name
              <input className={ui.select} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </label>
            <label className={ui.label}>Phone number
              <input className={ui.select} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="024 123 4567" autoComplete="off" />
            </label>
            <label className={`${ui.label} ${s.fullRow}`}>Delivery address
              <textarea className={ui.textarea} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House, street, area, city" />
            </label>
          </section>
          <label className={s.checkRow}>
            <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
            <span>Already paid</span>
          </label>
        </>
      )}
    </Dialog>
  );
}
