"use client";
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { api, ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/currency";
import { useWorkspace } from "@/lib/workspace";
import { downloadCsv, minorToCedis } from "../_commerce/csv";
import s from "./analytics.module.css";

type Range = 7 | 30 | 90;
const RANGES: Range[] = [7, 30, 90];
const RANGE_KEY = "krepton.analytics.range";

type Item = { nameSnapshot: string; unitPriceMinor: string; quantity: number };
type Order = { id: string; createdAt: string; paymentState: string; totalMinor: string; items?: Item[] };
type Enquiry = { id: string; status: string; createdAt: string };
type Day = { date: string; revenueMinor: number; orders: number };
type Funnel = { visited: number; viewedProduct: number; addedToCart: number; startedCheckout: number; ordered: number };
type Source = { source: string; share: number; orders: number };
type Contract = {
  revenueMinor: string | number; revenuePrevMinor: string | number; orders: number; ordersPrev: number;
  conversionPct?: number | null; conversionPrevPct?: number | null; avgOrderMinor: string | number; avgOrderPrevMinor: string | number;
  daily?: Day[]; funnel?: Funnel | null; sources?: Source[] | null; tracking?: boolean;
};
type Metrics = {
  revenue: bigint; revenuePrev: bigint; orders: number; ordersPrev: number; avg: bigint; avgPrev: bigint;
  conversion: number | null; conversionPrev: number | null; daily: Day[]; funnel: Funnel | null; sources: Source[] | null; hasAny: boolean;
};

/** Local calendar date as yyyy-mm-dd. */
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shortDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const longDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const big = (v: string | number | bigint | null | undefined) => { try { return BigInt(v ?? 0); } catch { return 0n; } };

function windowStarts(range: Range) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - (range - 1));
  const prevStart = new Date(start); prevStart.setDate(prevStart.getDate() - range);
  return { start, prevStart, end: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1) };
}

/** Revenue, orders, average and daily series from paid orders (grouped by local date). */
function derive(orders: Order[], range: Range): Metrics {
  const { start, prevStart, end } = windowStarts(range);
  const daily: Day[] = [];
  const index = new Map<string, Day>();
  for (let i = 0; i < range; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const row = { date: dayKey(d), revenueMinor: 0, orders: 0 };
    daily.push(row); index.set(row.date, row);
  }
  let revenue = 0n, revenuePrev = 0n, count = 0, countPrev = 0;
  for (const o of orders) {
    if (o.paymentState !== "paid") continue;
    const at = new Date(o.createdAt);
    const total = big(o.totalMinor);
    if (at >= start && at < end) {
      revenue += total; count++;
      const row = index.get(dayKey(at));
      if (row) { row.revenueMinor += Number(total); row.orders++; }
    } else if (at >= prevStart && at < start) { revenuePrev += total; countPrev++; }
  }
  return {
    revenue, revenuePrev, orders: count, ordersPrev: countPrev,
    avg: count ? revenue / BigInt(count) : 0n, avgPrev: countPrev ? revenuePrev / BigInt(countPrev) : 0n,
    conversion: null, conversionPrev: null, daily, funnel: null, sources: null, hasAny: count + countPrev > 0,
  };
}

function fromContract(c: Contract, fallback: Metrics): Metrics {
  const orders = Number(c.orders ?? 0), ordersPrev = Number(c.ordersPrev ?? 0);
  return {
    revenue: big(c.revenueMinor), revenuePrev: big(c.revenuePrevMinor), orders, ordersPrev,
    avg: big(c.avgOrderMinor), avgPrev: big(c.avgOrderPrevMinor),
    conversion: typeof c.conversionPct === "number" ? c.conversionPct : null,
    conversionPrev: typeof c.conversionPrevPct === "number" ? c.conversionPrevPct : null,
    daily: Array.isArray(c.daily) && c.daily.length ? c.daily : fallback.daily,
    funnel: c.funnel ?? null, sources: Array.isArray(c.sources) && c.sources.length ? c.sources : null,
    hasAny: orders + ordersPrev > 0 || fallback.hasAny,
  };
}

export default function AnalyticsPage() {
  return (
    <AppShell active="Analytics" width={1200}>
      <AnalyticsContent />
    </AppShell>
  );
}

function AnalyticsContent() {
  const { project, currency, loading } = useWorkspace();
  const name = useId();
  const [range, setRangeState] = useState<Range>(30);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [ordersState, setOrdersState] = useState<"loading" | "ok" | "forbidden" | "error">("loading");
  const [enquiries, setEnquiries] = useState<Enquiry[] | null>(null);
  const [contract, setContract] = useState<Contract | null | undefined>(undefined);

  useEffect(() => {
    const saved = Number(localStorage.getItem(RANGE_KEY));
    if (saved === 7 || saved === 30 || saved === 90) setRangeState(saved);
  }, []);
  const setRange = (r: Range) => { setRangeState(r); try { localStorage.setItem(RANGE_KEY, String(r)); } catch { /* private mode */ } };

  const projectId = project?.id;
  useEffect(() => {
    if (!projectId) return;
    let live = true;
    setOrdersState("loading");
    api<Order[]>(`/projects/${projectId}/orders`)
      .then((o) => { if (live) { setOrders(o); setOrdersState("ok"); } })
      .catch((e) => { if (live) { setOrders([]); setOrdersState(e instanceof ApiError && e.status === 403 ? "forbidden" : "error"); } });
    api<Enquiry[]>(`/projects/${projectId}/enquiries`).then((e) => { if (live) setEnquiries(e); }).catch(() => { if (live) setEnquiries([]); });
    return () => { live = false; };
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    let live = true;
    setContract(undefined);
    // CONTRACT: analytics
    api<Contract>(`/projects/${projectId}/analytics?range=${range}`)
      .then((c) => { if (live) setContract(c && typeof c === "object" ? c : null); })
      .catch(() => { if (live) setContract(null); });
    return () => { live = false; };
  }, [projectId, range]);

  const derived = useMemo(() => derive(orders ?? [], range), [orders, range]);
  const m = useMemo(() => (contract ? fromContract(contract, derived) : derived), [contract, derived]);
  const { start } = windowStarts(range);
  const startLabel = start.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const ready = !loading && project && contract !== undefined && ordersState !== "loading";
  const noFinance = ordersState === "forbidden" && !contract;

  function exportCsv() {
    downloadCsv(`krepton-analytics-last-${range}-days.csv`, [["Date", "Orders", `Revenue (${currency})`], ...m.daily.map((d) => [d.date, d.orders, minorToCedis(Math.round(d.revenueMinor))])]);
  }

  return (
    <>
      <header className={s.head}>
        <div className={s.titles}>
          <p className="eyebrow">{startLabel} – Today · compared with the period before</p>
          <h1>Analytics</h1>
        </div>
        <div className={s.actions}>
          <div className={s.seg} role="radiogroup" aria-label="Time period">
            {RANGES.map((r) => (
              <label key={r}>
                <input type="radio" name={name} value={r} checked={range === r} onChange={() => setRange(r)} />
                <span>{r} days</span>
              </label>
            ))}
          </div>
          <Button variant="secondary" onClick={exportCsv} disabled={!ready || noFinance}>Download CSV</Button>
        </div>
      </header>

      {!project && !loading ? (
        <section className="card"><div className={s.empty}><strong>No site yet</strong><p className="muted">Create a site and take your first order. Your numbers will show up here.</p></div></section>
      ) : !ready ? (
        <div className="stack" role="status" aria-label="Loading analytics">
          <div className="skeleton" style={{ height: 360 }} />
          <div className="skeleton" style={{ height: 240 }} />
        </div>
      ) : noFinance ? (
        <section className="card"><div className={s.empty}>
          <strong>You don&apos;t have access to sales figures</strong>
          <p className="muted">Revenue and orders need finance access. Ask the workspace owner to give you the Store operator role with finance access from Team.</p>
        </div></section>
      ) : (
        <>
          {ordersState === "error" && !contract && <div role="alert" className={s.errorNote}>We couldn&apos;t load your orders, so these figures may be incomplete. Refresh to try again.</div>}
          <RevenueCard m={m} range={range} currency={currency} />
          <div className={s.grid2}>
            <FunnelCard funnel={m.funnel} range={range} />
            <SourcesCard sources={m.sources} />
          </div>
          <div className={s.grid3}>
            <TopProducts orders={orders} range={range} currency={currency} state={ordersState} />
            <EnquiriesCard enquiries={enquiries} range={range} />
          </div>
        </>
      )}
    </>
  );
}

/* ---------- Revenue ---------- */

function Delta({ cur, prev, label }: { cur: number | bigint; prev: number | bigint; label: string }) {
  const c = Number(cur), p = Number(prev);
  if (!p) return <span className={`${s.delta} ${s.noDelta}`}>{c ? "New this period" : "No change data yet"}</span>;
  const pct = Math.round(((c - p) / p) * 100);
  if (pct === 0) return <span className={`${s.delta} ${s.flat}`}>No change</span>;
  const up = pct > 0;
  return (
    <span className={`${s.delta} ${up ? s.up : s.down}`}>
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      <span>{Math.abs(pct)}%<span className={s.srOnly}>{up ? " up" : " down"} on the period before ({label})</span></span>
    </span>
  );
}

function RevenueCard({ m, range, currency }: { m: Metrics; range: Range; currency: string }) {
  return (
    <section className="card" aria-labelledby="rev-title">
      <div className={s.cardHead}>
        <h2 id="rev-title" className={s.cardTitle}>Revenue</h2>
        <span className={s.sub}>Paid orders, last {range} days</span>
      </div>
      <div className={s.figures}>
        <div className={s.figure}>
          <span className={s.figLabel}>Revenue</span>
          <span className={s.figValue}>{formatMoney(m.revenue.toString(), currency)}</span>
          <Delta cur={m.revenue} prev={m.revenuePrev} label="revenue" />
        </div>
        <div className={s.figure}>
          <span className={s.figLabel}>Orders</span>
          <span className={s.figValue}>{m.orders.toLocaleString("en-GH")}</span>
          <Delta cur={m.orders} prev={m.ordersPrev} label="orders" />
        </div>
        {m.conversion !== null && (
          <div className={s.figure}>
            <span className={s.figLabel}>Visitors who bought</span>
            <span className={s.figValue}>{m.conversion.toFixed(1)}%</span>
            {m.conversionPrev !== null ? (() => {
              const d = Math.round((m.conversion - m.conversionPrev) * 10) / 10;
              return d === 0 ? <span className={`${s.delta} ${s.flat}`}>No change</span>
                : <span className={`${s.delta} ${d > 0 ? s.up : s.down}`}><span aria-hidden>{d > 0 ? "▲" : "▼"}</span>{Math.abs(d)} pts<span className={s.srOnly}>{d > 0 ? " up" : " down"} on the period before</span></span>;
            })() : <span className={`${s.delta} ${s.noDelta}`}>Of all visits</span>}
          </div>
        )}
        <div className={s.figure}>
          <span className={s.figLabel}>Average order</span>
          <span className={s.figValue}>{formatMoney(m.avg.toString(), currency)}</span>
          <Delta cur={m.avg} prev={m.avgPrev} label="average order" />
        </div>
      </div>
      {m.hasAny ? <RevenueChart daily={m.daily} currency={currency} /> : (
        <div className={s.soft}>
          <strong>No paid orders yet</strong>
          <p className="muted">This page fills in by itself. As soon as a customer pays for an order on your site, you&apos;ll see revenue, orders and a daily chart here, compared with the period before.</p>
        </div>
      )}
    </section>
  );
}

function RevenueChart({ daily, currency }: { daily: Day[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null);
  const n = daily.length;
  const peak = Math.max(...daily.map((d) => d.revenueMinor), 0);
  const max = peak > 0 ? peak * 1.12 : 1;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 1000 : 500);
  const y = (v: number) => 200 - (v / max) * 200;
  const pts = daily.map((d, i) => `${x(i).toFixed(1)},${y(d.revenueMinor).toFixed(1)}`);
  const line = `M${pts.join(" L")}`;
  const area = `${line} L${x(n - 1).toFixed(1)},200 L${x(0).toFixed(1)},200 Z`;

  function move(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setActive(n > 1 ? Math.round(f * (n - 1)) : 0);
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const cur = active ?? n - 1;
    const next = e.key === "ArrowLeft" ? cur - 1 : e.key === "ArrowRight" ? cur + 1 : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (next === null) return;
    e.preventDefault();
    setActive(Math.min(n - 1, Math.max(0, next)));
  }

  const a = active !== null ? daily[active] : undefined;
  const pctX = active !== null ? (x(active) / 1000) * 100 : 0;
  const pctY = a ? (y(a.revenueMinor) / 200) * 100 : 0;
  return (
    <div className={s.chartWrap}>
      {[1, 0.5, 0].map((f) => (
        <span key={f} className={s.yLabel} style={{ top: `${(1 - f) * 220}px` }} aria-hidden>
          {formatMoney(Math.round((max * f) / 100) * 100, currency, { compact: true })}
        </span>
      ))}
      <div className={s.chart} tabIndex={0} role="group" aria-label="Daily revenue chart. Use the left and right arrow keys to read each day."
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setActive(null)} onKeyDown={key}
        onFocus={() => setActive((v) => v ?? n - 1)} onBlur={() => setActive(null)}>
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {[0, 100, 200].map((g) => <line key={g} x1="0" x2="1000" y1={g} y2={g} className={s.grid} />)}
          <path d={area} className={s.area} />
          <path d={line} className={s.line} />
          {a && <line x1={x(active!)} x2={x(active!)} y1="0" y2="200" className={s.cursor} />}
        </svg>
        {a && (
          <>
            <span className={s.dot} style={{ left: `${pctX}%`, top: `${pctY}%` }} aria-hidden />
            <div className={`${s.tip} ${pctX < 15 ? s.tipLeft : pctX > 85 ? s.tipRight : ""}`} style={{ left: `${pctX}%`, top: `${pctY}%` }} aria-hidden>
              <strong>{longDate(a.date)}</strong>{formatMoney(Math.round(a.revenueMinor), currency)} · {a.orders} {a.orders === 1 ? "order" : "orders"}
            </div>
          </>
        )}
        <span className={s.srOnly} role="status" aria-live="polite">{a ? `${longDate(a.date)}: ${formatMoney(Math.round(a.revenueMinor), currency)}` : ""}</span>
      </div>
      <div className={s.xAxis} aria-hidden><span>{shortDate(daily[0]!.date)}</span><span>{shortDate(daily[n - 1]!.date)}</span></div>
      <table className={s.srOnly}>
        <caption>Daily revenue</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Revenue</th><th scope="col">Orders</th></tr></thead>
        <tbody>{daily.map((d) => <tr key={d.date}><th scope="row">{longDate(d.date)}</th><td>{formatMoney(Math.round(d.revenueMinor), currency)}</td><td>{d.orders}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/* ---------- Funnel and sources ---------- */

const NOT_TRACKING = "Visit tracking isn't collecting yet. Revenue and orders below are counted from your real orders.";

function Unavailable({ title }: { title: string }) {
  return (
    <section className="card" aria-label={title}>
      <h2 className={s.cardTitle} style={{ marginBottom: 12 }}>{title}</h2>
      <div className={s.soft}><strong>Not collecting yet</strong><p className="muted">{NOT_TRACKING}</p></div>
    </section>
  );
}

function FunnelCard({ funnel, range }: { funnel: Funnel | null; range: Range }) {
  const title = `From visit to order · last ${range} days`;
  if (!funnel) return <Unavailable title={title} />;
  const steps = [
    { label: "Visited", v: funnel.visited },
    { label: "Viewed a product", v: funnel.viewedProduct },
    { label: "Added to basket", v: funnel.addedToCart },
    { label: "Started checkout", v: funnel.startedCheckout },
    { label: "Ordered", v: funnel.ordered },
  ];
  const top = Math.max(steps[0]!.v, 1);
  const DROPS = ["don't look at a product", "who view a product don't add it to their basket", "who add to their basket don't start checkout", "who start checkout don't place an order"];
  let worst = -1, worstDrop = -1;
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1]!.v;
    if (prev <= 0) continue;
    const drop = 1 - steps[i]!.v / prev;
    if (drop > worstDrop) { worstDrop = drop; worst = i - 1; }
  }
  const tip = worst >= 0 && worstDrop > 0
    ? worst === 0 ? `Biggest drop: ${Math.round(worstDrop * 100)}% of visitors don't look at a product.` : `Biggest drop: ${Math.round(worstDrop * 100)}% of people ${DROPS[worst]}.`
    : null;
  return (
    <section className="card" aria-labelledby="funnel-title">
      <h2 id="funnel-title" className={s.cardTitle} style={{ marginBottom: 16 }}>{title}</h2>
      <ol className={s.funnel}>
        {steps.map((st, i) => {
          const prev = i ? steps[i - 1]!.v : 0;
          return (
            <li key={st.label} className={s.step}>
              <div className={s.stepTop}>
                <span className={s.stepName}>{st.label}</span>
                <span className={s.stepNum}>{st.v.toLocaleString("en-GH")}{i > 0 && prev > 0 ? ` · ${Math.round((st.v / prev) * 100)}% of the step before` : ""}</span>
              </div>
              <div className={s.track} role="img" aria-label={`${st.label}: ${st.v} people`}><div className={s.fill} style={{ width: `${(st.v / top) * 100}%` }} /></div>
            </li>
          );
        })}
      </ol>
      {tip && <p className={s.tipLine}>{tip}</p>}
    </section>
  );
}

const SOURCE_META: Record<string, { label: string; color: string }> = {
  direct: { label: "Direct", color: "var(--brand)" },
  search: { label: "Search", color: "var(--accent-strong)" },
  whatsapp: { label: "WhatsApp", color: "var(--success-text)" },
  instagram: { label: "Instagram", color: "var(--warning-text)" },
  facebook: { label: "Facebook", color: "var(--text-secondary)" },
  other: { label: "Other", color: "var(--border-strong)" },
};

function SourcesCard({ sources }: { sources: Source[] | null }) {
  const title = "Where buyers come from";
  if (!sources) return <Unavailable title={title} />;
  const rows = sources.map((r) => ({ ...r, meta: SOURCE_META[r.source.toLowerCase()] ?? { label: r.source, color: "var(--border-strong)" } }));
  const total = rows.reduce((t, r) => t + Math.max(0, r.share), 0) || 1;
  const R = 62, C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <section className="card" aria-labelledby="src-title">
      <h2 id="src-title" className={s.cardTitle} style={{ marginBottom: 16 }}>{title}</h2>
      <div className={s.donutRow}>
        <svg className={s.donut} viewBox="0 0 168 168" role="img" aria-label={`Buyer sources: ${rows.map((r) => `${r.meta.label} ${Math.round((r.share / total) * 100)}%`).join(", ")}`}>
          <g transform="rotate(-90 84 84)">
            <circle cx="84" cy="84" r={R} className={s.donutTrack} />
            {rows.map((r) => {
              const len = (Math.max(0, r.share) / total) * C;
              const el = <circle key={r.source} cx="84" cy="84" r={R} stroke={r.meta.color} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} />;
              offset += len;
              return el;
            })}
          </g>
        </svg>
        <ul className={s.legend}>
          {rows.map((r) => (
            <li key={r.source}>
              <span className={s.swatch} style={{ background: r.meta.color }} aria-hidden />
              <span>{r.meta.label}{r.orders > 0 && <span className={s.legendOrders}> · {r.orders} {r.orders === 1 ? "order" : "orders"}</span>}</span>
              <span className={s.legendPct}>{Math.round((r.share / total) * 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Top products and enquiries ---------- */

function TopProducts({ orders, range, currency, state }: { orders: Order[] | null; range: Range; currency: string; state: string }) {
  const rows = useMemo(() => {
    const { start, end } = windowStarts(range);
    const map = new Map<string, { units: number; revenue: bigint }>();
    for (const o of orders ?? []) {
      const at = new Date(o.createdAt);
      if (o.paymentState !== "paid" || at < start || at >= end) continue;
      for (const it of o.items ?? []) {
        const cur = map.get(it.nameSnapshot) ?? { units: 0, revenue: 0n };
        cur.units += it.quantity; cur.revenue += big(it.unitPriceMinor) * BigInt(it.quantity);
        map.set(it.nameSnapshot, cur);
      }
    }
    return [...map.entries()].sort((a, b) => b[1].units - a[1].units || Number(b[1].revenue - a[1].revenue)).slice(0, 5);
  }, [orders, range]);
  return (
    <section className="card" aria-labelledby="top-title">
      <div className={s.cardHead}><h2 id="top-title" className={s.cardTitle}>Top products</h2><span className={s.sub}>Last {range} days</span></div>
      {state !== "ok" ? <p className="muted">Product sales aren&apos;t available to you right now.</p>
        : rows.length === 0 ? <p className="muted">No products sold in this period yet. Your best sellers will show up here.</p> : (
          <ol className={s.mini}>
            {rows.map(([name, r], i) => (
              <li key={name}>
                <span className={s.rank} aria-hidden>{i + 1}</span>
                <span className={s.miniName}>{name}</span>
                <span className={s.miniNums}><strong>{r.units} sold</strong>{formatMoney(r.revenue.toString(), currency)}</span>
              </li>
            ))}
          </ol>
        )}
    </section>
  );
}

function EnquiriesCard({ enquiries, range }: { enquiries: Enquiry[] | null; range: Range }) {
  const { start, end } = windowStarts(range);
  const inRange = (enquiries ?? []).filter((e) => { const at = new Date(e.createdAt); return at >= start && at < end; });
  const unread = inRange.filter((e) => e.status === "new").length;
  return (
    <section className="card" aria-labelledby="enq-title">
      <div className={s.cardHead}><h2 id="enq-title" className={s.cardTitle}>Enquiries</h2><span className={s.sub}>Last {range} days</span></div>
      {enquiries === null ? <div className="skeleton" style={{ height: 48 }} /> : (
        <>
          <p className={s.bigNum}>{inRange.length.toLocaleString("en-GH")}</p>
          <p className="muted">{inRange.length === 0 ? "No messages from customers in this period." : `${inRange.length === 1 ? "message" : "messages"} from customers${unread ? `, ${unread} still unread` : ""}.`}</p>
        </>
      )}
    </section>
  );
}
