"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { formatMinor } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace";
import { downloadCsv, minorToCedis } from "../_commerce/csv";
import { ErrorNote, GateCard, SkeletonRows, errMsg } from "../_commerce/Dialog";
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
  totalMinor: string;
  paymentState: PaymentState;
  fulfilmentState: FulfilmentState;
  items: Item[];
  attempts?: { providerReference: string; state: string; refundState: string | null }[];
};
type Tone = "success" | "warning" | "critical" | "neutral" | "info";

const TABS = [["", "All"], ["pending", "Pending payment"], ["to_fulfil", "To fulfil"], ["fulfilled", "Fulfilled"]] as const;
type Tab = (typeof TABS)[number][0];
const PAY: Record<PaymentState, [string, Tone]> = { paid: ["Paid", "success"], pending: ["Pending", "warning"], failed: ["Unsuccessful", "critical"] };
const DATES = [["any", "Any time"], ["today", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"]] as const;

function fulfilment(o: Pick<Order, "paymentState" | "fulfilmentState">): [string, Tone] {
  if (o.fulfilmentState === "cancelled") return ["Cancelled", "neutral"];
  if (o.fulfilmentState === "fulfilled") return ["Fulfilled", "neutral"];
  if (o.paymentState === "pending") return ["Waiting for payment", "neutral"];
  if (o.paymentState === "failed") return ["Not paid", "neutral"];
  if (o.fulfilmentState === "in_progress") return ["In progress", "info"];
  return ["To fulfil", "warning"];
}

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

/** Figma screen 8 "Orders" (KRE-ORD-01, ORD-02). */
export default function OrdersPage() {
  return (
    <AppShell active="Orders">
      <OrdersContent />
    </AppShell>
  );
}

function Header({ onExport, canExport }: { onExport?: () => void; canExport?: boolean }) {
  return (
    <div className={ui.header}>
      <div className={ui.titles}>
        <h2>Orders</h2>
        <p className="muted">Only fulfil paid orders. Pending payments update on their own.</p>
      </div>
      <div className={ui.headerActions}>
        <Button variant="secondary" onClick={onExport} disabled={!canExport} title={canExport ? "Download these orders as a CSV file" : "No orders to export"}>Export</Button>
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

function OrdersList({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<Tab>("");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [payFilter, setPayFilter] = useState<"" | PaymentState>("");
  const [dateFilter, setDateFilter] = useState<(typeof DATES)[number][0]>("any");
  const [openId, setOpenId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) { setOrders(null); setError(""); }
    try {
      setOrders(await api<Order[]>(`/projects/${projectId}/orders${tab ? `?tab=${tab}` : ""}`));
      setError("");
    } catch (e) {
      setError(errMsg(e, "We couldn't load your orders."));
      if (!quiet) setOrders([]);
    }
  }, [projectId, tab]);

  useEffect(() => { void load(); }, [load]);

  // Pending payments update on their own: refresh quietly while any are on screen.
  const hasPending = !!orders?.some((o) => o.paymentState === "pending");
  useEffect(() => {
    if (!hasPending) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 30_000);
    return () => clearInterval(t);
  }, [hasPending, load]);

  useEffect(() => { if (searchOpen) searchRef.current?.focus(); }, [searchOpen]);
  useEffect(() => {
    if (!filterOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !filterRef.current?.contains(e.target as Node)) setFilterOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [filterOpen]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/^#/, "");
    const since = dateFilter === "any" ? 0 : dateFilter === "today" ? new Date(new Date().setHours(0, 0, 0, 0)).getTime() : Date.now() - Number(dateFilter) * 86_400_000;
    return (orders ?? []).filter((o) =>
      (!term || o.reference.toLowerCase().includes(term) || (o.shopperJson?.name ?? "").toLowerCase().includes(term) || (o.shopperJson?.phone ?? "").includes(term)) &&
      (!payFilter || o.paymentState === payFilter) &&
      new Date(o.createdAt).getTime() >= since);
  }, [orders, q, payFilter, dateFilter]);

  const activeFilters = (payFilter ? 1 : 0) + (dateFilter !== "any" ? 1 : 0);

  function exportCsv() {
    const label = TABS.find(([v]) => v === tab)![1].toLowerCase().replace(/\s+/g, "-");
    downloadCsv(`orders-${label}-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Order", "Date", "Customer", "Phone", "Email", "Items", "Subtotal", "Delivery", "Tax", "Total", "Currency", "Payment", "Fulfilment"],
      ...rows.map((o) => [
        o.reference, new Date(o.createdAt).toLocaleString("en-GB"), o.shopperJson?.name ?? "", o.shopperJson?.phone ?? "", o.shopperJson?.email ?? "",
        o.items.map((i) => `${i.quantity} x ${i.nameSnapshot}`).join("; "),
        minorToCedis(o.subtotalMinor), minorToCedis(o.deliveryMinor), minorToCedis(o.taxMinor), minorToCedis(o.totalMinor), o.currency,
        PAY[o.paymentState][0], fulfilment(o)[0],
      ]),
    ]);
  }

  const replace = (o: Order) => setOrders((list) => {
    const next = (list ?? []).map((x) => (x.id === o.id ? { ...x, ...o, items: x.items } : x));
    // Leave the "To fulfil" tab once it's done.
    return tab === "to_fulfil" ? next.filter((x) => x.fulfilmentState !== "fulfilled") : next;
  });

  return (
    <>
      <Header onExport={exportCsv} canExport={rows.length > 0} />
      {error && <ErrorNote onRetry={() => void load()}>{error}</ErrorNote>}
      <section className={`card ${ui.tableCard}`} aria-label="Orders">
        <div className={ui.toolbar}>
          <div role="tablist" aria-label="Order status" className={ui.tabs}>
            {TABS.map(([v, l]) => (
              <button key={v} type="button" role="tab" aria-selected={tab === v} aria-controls="orders-panel" className={ui.tab} onClick={() => setTab(v)}>{l}</button>
            ))}
          </div>
          <div className={ui.toolbarEnd}>
            {searchOpen && (
              <>
                <label htmlFor="order-search" className={ui.srOnly}>Search orders</label>
                <input id="order-search" ref={searchRef} type="search" className={ui.searchInput} placeholder="Order number, name or phone" value={q}
                  onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setQ(""); setSearchOpen(false); } }} />
              </>
            )}
            <button type="button" className={ui.iconBtn} aria-pressed={searchOpen} aria-label={searchOpen ? "Close search" : "Search orders"}
              onClick={() => { if (searchOpen) setQ(""); setSearchOpen(!searchOpen); }}>
              <img src="/commerce/search.svg" alt="" width={18} height={18} />
            </button>
            <div className={ui.popWrap} ref={filterRef}>
              <button type="button" className={ui.iconBtn} aria-expanded={filterOpen} aria-haspopup="dialog"
                aria-label={activeFilters ? `Filter orders, ${activeFilters} active` : "Filter orders"} onClick={() => setFilterOpen(!filterOpen)}>
                <img src="/commerce/filter.svg" alt="" width={18} height={18} />
              </button>
              {filterOpen && (
                <div className={ui.popover} role="dialog" aria-label="Filter orders">
                  <label className={ui.label}>
                    Payment
                    <select className={ui.select} value={payFilter} onChange={(e) => setPayFilter(e.target.value as "" | PaymentState)}>
                      <option value="">Any payment</option>
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                      <option value="failed">Unsuccessful</option>
                    </select>
                  </label>
                  <label className={ui.label}>
                    Date
                    <select className={ui.select} value={dateFilter} onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}>
                      {DATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                  <div className="row">
                    <button type="button" className={ui.linkBtn} onClick={() => { setPayFilter(""); setDateFilter("any"); }} disabled={!activeFilters}>Clear filters</button>
                    <div className="spacer" />
                    <Button variant="secondary" onClick={() => setFilterOpen(false)}>Done</Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div id="orders-panel" role="tabpanel" aria-busy={orders === null}>
          {orders === null ? <SkeletonRows rows={5} /> : rows.length === 0 ? (
            <div className={ui.tableEmpty}>
              {orders.length === 0 ? (
                <>
                  <strong>{tab === "" ? "No orders yet" : tab === "pending" ? "No payments waiting" : tab === "to_fulfil" ? "Nothing to fulfil" : "No fulfilled orders yet"}</strong>
                  <span className="muted">{tab === "" ? "When shoppers check out on your store, their orders show up here." : "Orders move here as their status changes."}</span>
                </>
              ) : (
                <>
                  <strong>No orders match</strong>
                  <button type="button" className={ui.linkBtn} onClick={() => { setQ(""); setPayFilter(""); setDateFilter("any"); }}>Clear search and filters</button>
                </>
              )}
            </div>
          ) : (
            <div className={ui.scroll}>
              <table className={`table ${ui.dataTable}`}>
                <thead>
                  <tr>
                    <th scope="col" className={s.colOrder}>Order</th>
                    <th scope="col" className={s.colDate}>Date</th>
                    <th scope="col" className={s.colCustomer}>Customer</th>
                    <th scope="col" className={s.colTotal}>Total</th>
                    <th scope="col" className={s.colPay}>Payment</th>
                    <th scope="col">Fulfilment</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => {
                    const [pl, pt] = PAY[o.paymentState];
                    const [fl, ft] = fulfilment(o);
                    return (
                      <tr key={o.id} onClick={() => setOpenId(o.id)}>
                        <td><button type="button" className={ui.rowBtn} onClick={(e) => { e.stopPropagation(); setOpenId(o.id); }} aria-label={`Open order ${o.reference}`}>#{o.reference.replace(/^KR-/, "")}</button></td>
                        <td>{when(o.createdAt)}</td>
                        <td>{o.shopperJson?.name || "—"}</td>
                        <td>{formatMinor(o.totalMinor, o.currency)}</td>
                        <td><Badge tone={pt}>{pl}</Badge></td>
                        <td><Badge tone={ft}>{fl}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <div className={ui.infoNote}>
        <img src="/commerce/info.svg" alt="" width={18} height={18} />
        <p>Payments marked Paid were confirmed by your provider. A pending payment can’t be fulfilled until it’s confirmed.</p>
      </div>

      {openId && <OrderDrawer projectId={projectId} orderId={openId} onClose={() => setOpenId(null)} onChanged={replace} />}
    </>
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

  return (
    <div className={s.scrim} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={s.drawer} role="dialog" aria-modal="true" aria-labelledby="order-title" tabIndex={-1}>
        <div className={s.drawerHead}>
          <div className={ui.dialogTitles}>
            <h3 id="order-title">{order ? `Order #${order.reference.replace(/^KR-/, "")}` : "Order"}</h3>
            {order && <p className="muted">{new Date(order.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · {order.reference}</p>}
          </div>
          <button type="button" className={ui.iconBtn} onClick={onClose} aria-label="Close order"><span aria-hidden="true">×</span></button>
        </div>
        <div className={s.drawerBody}>
          {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}
          {!order && !error && <SkeletonRows rows={6} />}
          {order && (
            <>
              <div className={s.badges}>
                <Badge tone={PAY[order.paymentState][1]}>{PAY[order.paymentState][0]}</Badge>
                <Badge tone={fulfilment(order)[1]}>{fulfilment(order)[0]}</Badge>
              </div>
              <section>
                <h4 className={s.sectionTitle}>Customer</h4>
                <dl className={ui.dl}>
                  <dt>Name</dt><dd>{sh.name || "—"}</dd>
                  <dt>Phone</dt><dd>{sh.phone ? <a href={`tel:${sh.phone}`}>{sh.phone}</a> : "—"}</dd>
                  {sh.email && <><dt>Email</dt><dd><a href={`mailto:${sh.email}`}>{sh.email}</a></dd></>}
                  {sh.address && <><dt>Delivery</dt><dd>{sh.address}</dd></>}
                </dl>
              </section>
              <section>
                <h4 className={s.sectionTitle}>Items</h4>
                <ul className={s.items}>
                  {order.items.map((i) => (
                    <li key={i.id} className={s.item}>
                      <span className={s.qty}>{i.quantity}×</span>
                      <span style={{ flex: 1 }}>{i.nameSnapshot}</span>
                      <span>{formatMinor(BigInt(i.unitPriceMinor) * BigInt(i.quantity), order.currency)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className={s.totals} aria-label="Totals">
                <div className={s.totalRow}><span className="muted">Subtotal</span><span>{formatMinor(order.subtotalMinor, order.currency)}</span></div>
                <div className={s.totalRow}><span className="muted">Delivery</span><span>{BigInt(order.deliveryMinor) === 0n ? "Free" : formatMinor(order.deliveryMinor, order.currency)}</span></div>
                {BigInt(order.taxMinor) > 0n && <div className={s.totalRow}><span className="muted">Tax</span><span>{formatMinor(order.taxMinor, order.currency)}</span></div>}
                <div className={`${s.totalRow} ${s.grand}`}><span>Total</span><span>{formatMinor(order.totalMinor, order.currency)}</span></div>
              </section>
              {!!order.attempts?.length && (
                <section>
                  <h4 className={s.sectionTitle}>Payment</h4>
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
            {actionError && <ErrorNote>{actionError}</ErrorNote>}
            {!paid ? (
              <>
                <p className="muted">{order.paymentState === "pending"
                  ? "This payment isn't confirmed yet. You can fulfil the order once your provider confirms it. It updates on its own."
                  : "This payment didn't go through, so there's nothing to fulfil. The shopper can try again from your store."}</p>
                <div className={s.footActions}><Button disabled aria-disabled="true">Mark as fulfilled</Button></div>
              </>
            ) : (
              <div className={s.footActions}>
                {order.fulfilmentState === "new" && (
                  <Button variant="secondary" onClick={() => setState("in_progress")} disabled={!!busy}>{busy === "in_progress" ? "Saving…" : "Start preparing"}</Button>
                )}
                <Button onClick={() => setState("fulfilled")} disabled={!!busy}>{busy === "fulfilled" ? "Saving…" : "Mark as fulfilled"}</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
