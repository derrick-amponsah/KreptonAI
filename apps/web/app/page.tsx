"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import btn from "@/components/Button.module.css";
import { SetupGuide, type SetupStep } from "@/components/SetupGuide";
import { api, ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/currency";
import { useWorkspace, type SetupStepState } from "@/lib/workspace";
import { HOSTED_DOMAIN } from "./sites/_shared/site";
import styles from "./home.module.css";

export default function HomePage() {
  return (
    <AppShell active="Home" width={1100}>
      <HomeContent />
    </AppShell>
  );
}

type OrderItem = { nameSnapshot: string; quantity: number; productId?: string | null };
type Order = {
  id: string;
  reference: string;
  createdAt: string;
  currency: string;
  totalMinor: string;
  paymentState: "pending" | "paid" | "failed";
  fulfilmentState: "new" | "in_progress" | "fulfilled" | "cancelled";
  shopperJson?: { name?: string; address?: string };
  items: OrderItem[];
};
type Enquiry = { id: string; status: string; createdAt: string };
type Product = { id: string; name: string; state: string; stock: number | null };
type Store = { provider?: string | null; providerAccountRef?: string | null } | null;
type Check = { id: string; status: string };

type Data = {
  orders: Order[];
  /** True when the signed-in role can't see orders (finance access). */
  ordersDenied: boolean;
  enquiries: Enquiry[];
  products: Product[];
  store: Store;
  whatsappUnverified: boolean;
};

const DAY = 86_400_000;
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

const isToday = (iso: string, now: Date) => new Date(iso).toDateString() === now.toDateString();
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function dateLine(d: Date) {
  const wd = d.toLocaleDateString("en-GB", { weekday: "long" });
  const rest = d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return `${wd}, ${rest}`;
}
function greeting(d: Date) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
function timeAgo(iso: string, now: number) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "Yesterday" : `${d} days ago`;
}
function sum(orders: Order[]) {
  return orders.reduce((a, o) => a + BigInt(o.totalMinor), 0n);
}
function area(o: Order) {
  const parts = (o.shopperJson?.address ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1]! : "";
}
function itemSummary(o: Order) {
  const first = o.items[0];
  if (!first) return "No items";
  const more = o.items.length - 1;
  return `${first.quantity > 1 ? `${first.quantity} × ` : ""}${first.nameSnapshot}${more > 0 ? ` +${more} more` : ""}`;
}
function statusBadge(o: Order): { tone: "success" | "warning" | "info" | "critical" | "neutral"; label: string } {
  if (o.fulfilmentState === "cancelled") return { tone: "neutral", label: "Cancelled" };
  if (o.paymentState === "pending") return { tone: "warning", label: "Pending" };
  if (o.paymentState === "failed") return { tone: "critical", label: "Unsuccessful" };
  if (o.fulfilmentState === "fulfilled") return { tone: "success", label: "Delivered" };
  if (o.fulfilmentState === "in_progress") return { tone: "info", label: "In progress" };
  return { tone: "warning", label: "To ship" };
}

function guideSteps(setup: SetupStepState[], projectId: string | undefined): SetupStep[] {
  const site = projectId ? `/sites/${projectId}` : null;
  const meta: Record<string, Omit<SetupStep, "id" | "label" | "done">> = {
    launch: { href: "/welcome", description: "Answer three quick questions so we set up the right tools for you.", action: { label: "Get started", href: "/welcome" } },
    brief: site ? { href: `${site}/brief`, description: "Tell Krepton who your customers are and how they reach you. It only uses what you write.", action: { label: "Open brief", href: `${site}/brief` } } : {},
    draft: site ? { href: `${site}/editor`, description: "Krepton writes your pages from the brief. Anything it can’t confirm, like prices or opening hours, is flagged for you to fill in.", action: { label: "Generate draft", href: `${site}/editor` } } : {},
    edit: site ? { href: `${site}/editor`, description: "Check every page reads the way you speak to customers, and fill in anything flagged.", action: { label: "Open editor", href: `${site}/editor` } } : {},
    preview: site ? { href: `${site}/preview`, description: "See your site the way customers will on their phones, and fix any flags before you publish.", action: { label: "Preview site", href: `${site}/preview` } } : {},
    publish: site ? { href: `${site}/domain`, description: "Choose your address and go live. You can take the site offline at any time.", action: { label: "Publish", href: `${site}/domain` } } : {},
  };
  return setup.map((s) => ({ ...s, ...meta[s.id] }));
}

/** Loads everything the dashboard derives from, and refreshes every 30 seconds while the tab is visible. */
function useHomeData(projectId: string | undefined) {
  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    if (!projectId) return;
    const base = `/projects/${projectId}`;
    let ordersDenied = false;
    const [orders, enquiries, products, store, checks] = await Promise.all([
      api<Order[]>(`${base}/orders`).catch((e) => { if (e instanceof ApiError && e.status === 403) ordersDenied = true; return [] as Order[]; }),
      api<Enquiry[]>(`${base}/enquiries`).catch(() => [] as Enquiry[]),
      api<Product[]>(`${base}/products`).catch(() => [] as Product[]),
      api<Store>(`${base}/store`).catch(() => null),
      api<Check[]>(`${base}/checks`).catch(() => [] as Check[]),
    ]);
    setData({
      orders: Array.isArray(orders) ? orders : [],
      ordersDenied,
      enquiries: Array.isArray(enquiries) ? enquiries : [],
      products: Array.isArray(products) ? products : [],
      store,
      whatsappUnverified: Array.isArray(checks) && checks.some((c) => c.id === "main_action" && c.status === "needs_attention"),
    });
    setNow(new Date());
  }, [projectId]);

  useEffect(() => {
    setData(null);
    void load();
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30_000);
    const vis = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [load]);

  return { data, now };
}

type Task = { id: string; text: string; action: { label: string; href: string } };

function useDismissed(now: Date) {
  const key = `krepton.home.dismissed.${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    try { setIds(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch { setIds([]); }
  }, [key]);
  const dismiss = (id: string) => {
    const next = [...ids, id];
    setIds(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return { ids, dismiss };
}

function HomeContent() {
  const { user, project, projects, setup, loading, refresh } = useWorkspace();
  const projectId = project?.id;
  const { data, now } = useHomeData(projectId);

  if (loading) return <HomeSkeleton />;
  if (!user) {
    return (
      <section className={`${styles.card} ${styles.error}`} role="alert">
        <h2 className={styles.cardTitle}>We couldn’t load your workspace</h2>
        <p className="muted">Check your connection and try again.</p>
        <div><Button variant="secondary" onClick={() => void refresh()}>Try again</Button></div>
      </section>
    );
  }

  const first = user.firstName?.trim() || user.name.trim().split(/\s+/)[0] || "there";

  if (!project || projects.length === 0) {
    return (
      <>
        <header className={styles.header}>
          <p className="eyebrow">{dateLine(new Date())}</p>
          <h1>{greeting(new Date())}, {first}</h1>
        </header>
        <section className={`${styles.card} ${styles.empty}`} aria-labelledby="first-title">
          <h2 id="first-title" className={styles.cardTitle}>Create your first site</h2>
          <p className="muted">Answer three quick questions and Krepton sets up the right tools for you. It takes about two minutes.</p>
          <div><Link href="/welcome" className={`${btn.btn} ${btn.primary} ${styles.linkBtn}`}>Create your first site</Link></div>
        </section>
      </>
    );
  }

  return <Dashboard first={first} data={data} now={now} setup={setup} />;
}

function Dashboard({ first, data, now, setup }: { first: string; data: Data | null; now: Date; setup: SetupStepState[] }) {
  const { project, currency } = useWorkspace();
  const p = project!;
  const { ids: dismissed, dismiss } = useDismissed(now);

  const steps = useMemo(() => guideSteps(setup, p.id), [setup, p.id]);
  const setupDone = steps.length > 0 && steps.every((s) => s.done);
  const isStore = p.type === "store";

  const tasks = useMemo<Task[]>(() => {
    if (!data) return [];
    const out: Task[] = [];
    const ship = data.orders.filter((o) => o.paymentState === "paid" && (o.fulfilmentState === "new" || o.fulfilmentState === "in_progress")).length;
    if (ship > 0) out.push({ id: "ship", text: `${ship} ${ship === 1 ? "order" : "orders"} ready to ship`, action: { label: "Open orders", href: "/orders?tab=ship" } });
    const msgs = data.enquiries.filter((e) => e.status === "new").length;
    if (msgs > 0) out.push({ id: "msgs", text: `${msgs} new ${msgs === 1 ? "message" : "messages"}`, action: { label: "Reply", href: "/messages" } });
    data.products.filter((x) => x.state === "published" && x.stock !== null && x.stock <= 5).slice(0, 3).forEach((x) =>
      out.push({ id: `low:${x.id}`, text: `${x.name} is running low${x.stock === 0 ? " (sold out)" : ` (${x.stock} left)`}`, action: { label: "Restock", href: `/products/${x.id}` } }));
    if (isStore && !data.store?.providerAccountRef) out.push({ id: "pay", text: "Connect payments to take orders", action: { label: "Connect payments", href: "/settings" } });
    if (data.whatsappUnverified) out.push({ id: "wa", text: "Verify your WhatsApp number", action: { label: "Verify number", href: `/sites/${p.id}/brief` } });
    return out;
  }, [data, isStore, p.id]);
  const visible = tasks.filter((t) => !dismissed.includes(t.id));

  const summary = !data ? "Checking your shop…" : visible.length === 0 ? "You’re all caught up." : `${WORDS[Math.min(visible.length, 10)]} ${visible.length === 1 ? "thing needs" : "things need"} you.`;

  return (
    <>
      <header className={styles.header}>
        <p className="eyebrow">{dateLine(now)}</p>
        <h1>{greeting(now)}, {first}</h1>
        <p className="muted" aria-live="polite">{summary}</p>
      </header>

      {!setupDone && <SetupGuide steps={steps} id="setup-guide" />}

      {!data ? (
        <div className={styles.grid} role="status" aria-label="Loading your dashboard">
          <div className={`skeleton ${styles.skelBig}`} />
          <div className={`skeleton ${styles.skelBig}`} />
        </div>
      ) : (
        <div className={styles.grid}>
          {isStore && <SalesCard data={data} now={now} currency={currency} />}
          <NeedsCard tasks={visible} onDismiss={dismiss} />
          {isStore && <SellingCard data={data} now={now} />}
          {isStore && <OrdersFeed data={data} now={now} currency={currency} />}
          <SiteCard wide={isStore} />
        </div>
      )}
    </>
  );
}

/* ---------- Sales today ---------- */

const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8a to 8p
const hourLabel = (h: number) => (h === 12 ? "12p" : h > 12 ? `${h - 12}p` : `${h}a`);

function SalesCard({ data, now, currency }: { data: Data; now: Date; currency: string }) {
  if (data.ordersDenied) {
    return (
      <section className={`${styles.card} ${styles.wide}`} aria-labelledby="sales-title">
        <h2 id="sales-title" className={styles.cardTitle}>Sales today</h2>
        <p className="muted">Your role doesn’t include access to sales and orders. Ask the workspace owner if you need it.</p>
      </section>
    );
  }
  const paid = data.orders.filter((o) => o.paymentState === "paid");
  const today = paid.filter((o) => isToday(o.createdAt, now));
  const lastWeekDay = new Date(now.getTime() - 7 * DAY);
  const lwAll = paid.filter((o) => new Date(o.createdAt).toDateString() === lastWeekDay.toDateString());
  const lwSoFar = lwAll.filter((o) => new Date(o.createdAt).getTime() <= lastWeekDay.getTime());
  const total = sum(today);
  const lwTotal = sum(lwSoFar);
  const change = lwTotal > 0n ? Math.round((Number(total - lwTotal) / Number(lwTotal)) * 100) : null;
  const avg = today.length ? total / BigInt(today.length) : 0n;
  const enquiriesToday = data.enquiries.filter((e) => isToday(e.createdAt, now)).length;
  const weekday = lastWeekDay.toLocaleDateString("en-GB", { weekday: "long" });

  const byHour = (list: Order[]) => HOURS.map((h) => Number(sum(list.filter((o) => new Date(o.createdAt).getHours() === h))));
  const t = byHour(today);
  const l = byHour(lwAll);

  return (
    <section className={`${styles.card} ${styles.wide}`} aria-labelledby="sales-title">
      <div className={styles.cardHead}>
        <h2 id="sales-title" className={styles.cardTitle}>Sales today</h2>
        <span className={styles.live}><span className={styles.liveDot} aria-hidden="true" />Live</span>
      </div>
      <div className={styles.salesBody}>
        <div className={styles.salesLeft}>
          <p className={styles.big}>{formatMoney(total, currency)}</p>
          {change !== null && (
            <p className={`${styles.change} ${change < 0 ? styles.down : styles.up}`}>
              <span aria-hidden="true">{change < 0 ? "↓" : "↑"}</span> {Math.abs(change)}% vs last {weekday} at this time
            </p>
          )}
          <dl className={styles.stats}>
            <div><dt>Orders today</dt><dd>{today.length}</dd></div>
            <div><dt>Average order</dt><dd>{today.length ? formatMoney(avg, currency) : "—"}</dd></div>
            <div><dt>Enquiries today</dt><dd>{enquiriesToday}</dd></div>
          </dl>
        </div>
        <div className={styles.chartWrap}>
          <div className={styles.chartHead}>
            <span className={styles.chartTitle}>By hour</span>
            <span className={styles.legend}><i className={styles.swToday} aria-hidden="true" />Today</span>
            <span className={styles.legend}><i className={styles.swLast} aria-hidden="true" />Last {weekday}</span>
          </div>
          <HourChart today={t} last={l} nowHour={now.getHours()} currency={currency} weekday={weekday} />
        </div>
      </div>
    </section>
  );
}

function HourChart({ today, last, nowHour, currency, weekday }: { today: number[]; last: number[]; nowHour: number; currency: string; weekday: string }) {
  const W = 560, H = 150, top = 8, base = 128;
  const slot = W / HOURS.length;
  const bw = 12;
  const max = Math.max(1, ...today, ...last);
  const y = (v: number) => base - (v / max) * (base - top);
  const nowIdx = HOURS.indexOf(nowHour);
  const totalToday = today.reduce((a, b) => a + b, 0);
  return (
    <svg className={styles.chart} viewBox={`0 0 ${W} ${H}`} role="img" preserveAspectRatio="none"
      aria-label={`Sales by hour, 8am to 8pm. Today ${formatMoney(totalToday, currency)} so far, compared with last ${weekday}.`}>
      <line x1="0" x2={W} y1={base} y2={base} className={styles.axis} />
      {HOURS.map((h, i) => {
        const cx = i * slot + slot / 2;
        return (
          <g key={h}>
            <title>{`${hourLabel(h)}: ${formatMoney(today[i], currency)} today, ${formatMoney(last[i], currency)} last ${weekday}`}</title>
            {last[i]! > 0 && <rect x={cx - bw - 1} y={y(last[i]!)} width={bw} height={base - y(last[i]!)} rx="2" className={styles.barLast} />}
            {today[i]! > 0 && <rect x={cx + 1} y={y(today[i]!)} width={bw} height={base - y(today[i]!)} rx="2" className={styles.barToday} />}
            {i % 2 === 0 && <text x={cx} y={H - 6} textAnchor="middle" className={styles.tick}>{hourLabel(h)}</text>}
          </g>
        );
      })}
      {nowIdx >= 0 && (
        <g>
          <line x1={nowIdx * slot + slot / 2} x2={nowIdx * slot + slot / 2} y1={top} y2={base} className={styles.nowLine} />
          <text x={nowIdx * slot + slot / 2} y={top - 1} textAnchor="middle" className={styles.nowText}>now</text>
        </g>
      )}
    </svg>
  );
}

/* ---------- Needs you ---------- */

function NeedsCard({ tasks, onDismiss }: { tasks: Task[]; onDismiss: (id: string) => void }) {
  return (
    <section className={styles.card} aria-labelledby="needs-title">
      <div className={styles.cardHead}>
        <h2 id="needs-title" className={styles.cardTitle}>Needs you</h2>
        {tasks.length > 0 && <span className={styles.count} aria-label={`${tasks.length} tasks`}>{tasks.length}</span>}
      </div>
      {tasks.length === 0 ? (
        <p className="muted">Nothing needs you right now. New orders and messages will show up here.</p>
      ) : (
        <ul className={styles.list}>
          {tasks.map((t) => (
            <li key={t.id} className={styles.task}>
              <span className={styles.taskText}>{t.text}</span>
              <Link href={t.action.href} className={`${btn.btn} ${btn.secondary} ${styles.linkBtn}`}>{t.action.label}</Link>
              <button type="button" className={styles.x} aria-label={`Dismiss for today: ${t.text}`} onClick={() => onDismiss(t.id)}>
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------- Orders feed ---------- */

function OrdersFeed({ data, now, currency }: { data: Data; now: Date; currency: string }) {
  const latest = [...data.orders].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 6);
  return (
    <section className={`${styles.card} ${styles.wide}`} aria-labelledby="feed-title">
      <div className={styles.cardHead}>
        <h2 id="feed-title" className={styles.cardTitle}>Orders, as they happen</h2>
        <Link href="/orders" className={styles.more}>All orders</Link>
      </div>
      {data.ordersDenied ? (
        <p className="muted">Your role doesn’t include access to orders.</p>
      ) : latest.length === 0 ? (
        <p className="muted">No orders yet. When shoppers check out on your store, they show up here.</p>
      ) : (
        <ul className={styles.list}>
          {latest.map((o) => {
            const b = statusBadge(o);
            const where = area(o);
            return (
              <li key={o.id}>
                <Link href="/orders" className={styles.feedRow}>
                  <span className={styles.feedMain}>
                    <span className={styles.rowTitle}>{o.reference} <span className={styles.rowMeta}>· {itemSummary(o)}</span></span>
                    <span className={styles.rowMeta}>{o.shopperJson?.name || "Customer"}{where ? ` · ${where}` : ""} · {timeAgo(o.createdAt, now.getTime())}</span>
                  </span>
                  <span className={styles.amount}>{formatMoney(o.totalMinor, o.currency || currency)}</span>
                  <Badge tone={b.tone}>{b.label}</Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ---------- Selling this week ---------- */

function SellingCard({ data, now }: { data: Data; now: Date }) {
  const since = now.getTime() - 7 * DAY;
  const map = new Map<string, { name: string; units: number; productId: string | null }>();
  for (const o of data.orders) {
    if (o.paymentState !== "paid" || new Date(o.createdAt).getTime() < since) continue;
    for (const i of o.items) {
      const key = i.productId ?? i.nameSnapshot;
      const cur = map.get(key) ?? { name: i.nameSnapshot, units: 0, productId: i.productId ?? null };
      cur.units += i.quantity;
      map.set(key, cur);
    }
  }
  const top = [...map.values()].sort((a, b) => b.units - a.units).slice(0, 3);
  const max = Math.max(1, ...top.map((t) => t.units));
  const todayStart = startOfDay(now);
  const soldToday = data.orders.some((o) => o.paymentState === "paid" && new Date(o.createdAt).getTime() >= todayStart);
  return (
    <section className={styles.card} aria-labelledby="sell-title">
      <div className={styles.cardHead}>
        <h2 id="sell-title" className={styles.cardTitle}>{soldToday ? "Selling today" : "Selling this week"}</h2>
        <Link href="/products" className={styles.more}>All products</Link>
      </div>
      {top.length === 0 ? (
        <p className="muted">No sales in the last 7 days yet.</p>
      ) : (
        <ul className={styles.list}>
          {top.map((t) => (
            <li key={t.productId ?? t.name} className={styles.sellRow}>
              <div className={styles.sellTop}>
                {t.productId ? <Link href={`/products/${t.productId}`} className={styles.rowTitle}>{t.name}</Link> : <span className={styles.rowTitle}>{t.name}</span>}
                <span className={styles.rowMeta}>{t.units} sold</span>
              </div>
              <div className={styles.track} role="presentation"><div className={styles.fill} style={{ width: `${(t.units / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------- Your site ---------- */

function SiteCard({ wide }: { wide: boolean }) {
  const { project } = useWorkspace();
  const p = project!;
  const status = p.status === "live" ? { tone: "success" as const, label: "Live" } : p.status === "offline" ? { tone: "warning" as const, label: "Offline" } : { tone: "neutral" as const, label: "Draft" };
  const host = p.address?.subdomain ? `${p.address.subdomain}.${HOSTED_DOMAIN}` : null;
  return (
    <section className={`${styles.card} ${wide ? styles.wide : ""}`} aria-labelledby="site-title">
      <div className={styles.cardHead}>
        <h2 id="site-title" className={styles.cardTitle}>Your site</h2>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <p className={styles.rowTitle}>{p.name}</p>
      <p className={styles.rowMeta}>{host ?? "No address yet. Choose one when you publish."}</p>
      <div className={styles.siteActions}>
        <Link href={`/sites/${p.id}/editor`} className={`${btn.btn} ${btn.secondary} ${styles.linkBtn}`}>Edit site</Link>
        {p.status === "live" && host && (
          <a href={`https://${host}`} target="_blank" rel="noreferrer" className={`${btn.btn} ${btn.secondary} ${styles.linkBtn}`}>Visit <span aria-hidden="true">↗</span><span className={styles.srOnly}> (opens in a new tab)</span></a>
        )}
        {p.hasUnpublished && <Link href={`/sites/${p.id}/domain`} className={`${btn.btn} ${btn.primary} ${styles.linkBtn}`}>Publish changes</Link>}
      </div>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="stack" aria-label="Loading your workspace" role="status">
      <div className="skeleton" style={{ height: 60, width: 320 }} />
      <div className="skeleton" style={{ height: 180, borderRadius: 14 }} />
      <div className="skeleton" style={{ height: 360, borderRadius: 12 }} />
    </div>
  );
}
