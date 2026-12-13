"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import btnStyles from "@/components/Button.module.css";
import { Field } from "@/components/Field";
import { ProgressBar } from "@/components/ProgressBar";
import { api } from "@/lib/api";
import { CURRENCIES, currencyInfo, formatMoney, parseMajor } from "@/lib/currency";
import { useWorkspace } from "@/lib/workspace";
import { cedisToMinor, downloadCsv, minorToCedis, parseCsv } from "../_commerce/csv";
import { Dialog, ErrorNote, GateCard, SkeletonRows, errMsg } from "../_commerce/Dialog";
import {
  LOW_STOCK, PLACEHOLDER_PRICE, createCollection, isLowStock, loadCollections, nameFromFile, statusOf, toMinor, unitsOf, uploadPhoto, useCoverUrl, variantsSummary,
  type Collection, type Product, type StatusKind, type StoreSettings, type TaxRule,
} from "../_commerce/products";
import ui from "../_commerce/ui.module.css";
import s from "./products.module.css";

const freeKey = (projectId: string) => `krepton.freeDelivery.${projectId}`;
type Tab = "all" | "active" | "low" | "draft";

export default function ProductsPage() {
  return (
    <AppShell active="Products" width={1100}>
      <ProductsContent />
    </AppShell>
  );
}

function ProductsContent() {
  const { project, loading } = useWorkspace();
  if (loading) return <><Header /><section className={`card ${ui.tableCard}`}><SkeletonRows /></section></>;
  if (!project) {
    return (
      <>
        <Header />
        <GateCard icon="/commerce/products-44.svg" title="Start a project first" body="Products belong to a site with a store. Choose what to launch and we'll set up the store for you."
          action={<Link href="/welcome" className={ui.linkBtn}>Choose what to launch</Link>} />
      </>
    );
  }
  if (project.type !== "store") {
    return (
      <>
        <Header />
        <GateCard icon="/commerce/products-44.svg" title={`${project.name} doesn't have a store`}
          body="Products, checkout and mobile money come with a site with a store. Start a store project to sell from your site."
          action={<Link href="/welcome" className={ui.linkBtn}>Add a store</Link>} />
      </>
    );
  }
  return <Store projectId={project.id} />;
}

function Header({ eyebrow, onImport, onSettings, addable }: { eyebrow?: string; onImport?: () => void; onSettings?: () => void; addable?: boolean }) {
  return (
    <div className={s.head}>
      <div className={s.headTitles}>
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h1>Products</h1>
      </div>
      <div className={s.headActions}>
        <Button variant="secondary" onClick={onImport} disabled={!onImport}>Import</Button>
        <Button variant="secondary" onClick={onSettings} disabled={!onSettings}>Store settings</Button>
        {addable ? <Link href="/products/new" className={`${btnLink} ${btnPrimary}`}>Add product</Link> : <Button disabled title="Products need a store project">Add product</Button>}
      </div>
    </div>
  );
}
// Button styles for a link: reuse the Button module classes.
const btnLink = btnStyles.btn;
const btnPrimary = btnStyles.primary;

function Store({ projectId }: { projectId: string }) {
  const { refresh } = useWorkspace();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [settings, setSettings] = useState<StoreSettings>(null);
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [collection, setCollection] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [p, st, col] = await Promise.all([
        api<Product[]>(`/projects/${projectId}/products`),
        api<StoreSettings>(`/projects/${projectId}/store`).catch(() => null),
        loadCollections(projectId),
      ]);
      setProducts(p);
      setSettings(st);
      setCollections(col);
    } catch (e) {
      setError(errMsg(e, "We couldn't load your products."));
      setProducts([]);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const currency = settings?.currency?.trim() || "GHS";
  const flash = (m: string) => { setNotice(m); setTimeout(() => setNotice(""), 5000); };

  const stats = useMemo(() => {
    const list = products ?? [];
    let units = 0, retail = 0n, tracked = false;
    for (const p of list) {
      const u = unitsOf(p);
      if (u === null) continue;
      tracked = true;
      units += u;
      retail += toMinor(p.priceMinor) * BigInt(u);
    }
    return { count: list.length, units, retail, tracked, low: list.filter(isLowStock).length };
  }, [products]);

  const eyebrow = products && products.length
    ? [`${stats.count} product${stats.count === 1 ? "" : "s"}`, ...(stats.tracked ? [`${stats.units.toLocaleString("en-GH")} in stock`, `${formatMoney(stats.retail.toString(), currency)} at retail`] : [])].join(" · ")
    : undefined;

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (products ?? []).filter((p) => {
      if (tab === "active" && p.state !== "published") return false;
      if (tab === "low" && !isLowStock(p)) return false;
      if (tab === "draft" && p.state !== "draft") return false;
      if (collection && !(p.collections ?? []).some((c) => c.id === collection)) return false;
      return !term || p.name.toLowerCase().includes(term);
    });
  }, [products, tab, q, collection]);

  const sold = useMemo(() => (products ?? []).filter((p) => (p.soldThisMonth ?? 0) > 0).sort((a, b) => (b.soldThisMonth ?? 0) - (a.soldThisMonth ?? 0)), [products]);

  async function duplicate(p: Product) {
    try {
      const body: Record<string, unknown> = {
        name: `${p.name} (copy)`, description: p.description ?? undefined, priceMinor: p.priceMinor, currency: p.currency,
        availability: p.availability, state: "draft",
      };
      if (typeof p.stock === "number") body.stock = p.stock;
      if (p.imageAssetId) body.imageAssetId = p.imageAssetId;
      // CONTRACT: product.extra
      if (p.costMinor) body.costMinor = p.costMinor;
      if (p.variants?.length) body.variants = p.variants.map(({ optionName, name, stock, priceDeltaMinor }) => ({ optionName, name, stock, priceDeltaMinor }));
      if (p.images?.length) body.imageAssetIds = p.images.map((i) => i.assetId);
      if (p.collections?.length) body.collectionIds = p.collections.map((c) => c.id);
      const copy = await api<Product>(`/projects/${projectId}/products`, { method: "POST", body: JSON.stringify(body) });
      setProducts((list) => [...(list ?? []), { ...p, ...copy }].sort((a, b) => a.name.localeCompare(b.name)));
      flash(`${copy.name} created as a draft.`);
    } catch (e) {
      flash(errMsg(e, "We couldn't duplicate that product."));
    }
  }

  async function dropPhotos(files: File[]) {
    const images = files.filter((f) => /^image\/(png|jpe?g|webp)$/.test(f.type));
    if (!images.length) { flash("Drop PNG, JPG or WebP photos."); return; }
    let made = 0;
    const failed: string[] = [];
    for (const f of images) {
      const name = nameFromFile(f.name);
      try {
        const up = await uploadPhoto(projectId, f, { altText: name });
        const p = await api<Product>(`/projects/${projectId}/products`, {
          method: "POST",
          // A draft needs a price to exist: 0.01 is a placeholder the edit page shows as empty.
          body: JSON.stringify({ name, priceMinor: PLACEHOLDER_PRICE, currency, availability: "available", state: "draft", imageAssetId: up.assetId }),
        });
        made++;
        setProducts((list) => [...(list ?? []), p].sort((a, b) => a.name.localeCompare(b.name)));
      } catch { failed.push(f.name); }
    }
    flash(`${made} draft${made === 1 ? "" : "s"} created from your photos. Add a price to each, then put them on sale.${failed.length ? ` ${failed.length} couldn't be added.` : ""}`);
  }

  async function newCollection(name: string) {
    try {
      const c = await createCollection(projectId, name);
      setCollections((list) => [...(list ?? []), { ...c, productCount: c.productCount ?? 0 }]);
    } catch (e) { flash(errMsg(e, "We couldn't create that collection.")); }
  }

  const header = <Header eyebrow={eyebrow} addable onImport={() => setImporting(true)} onSettings={() => setShowSettings(true)} />;

  return (
    <>
      {header}
      {notice && <div role="status" className={ui.successNote}>{notice}</div>}
      {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}

      {products === null ? (
        <section className={`card ${ui.tableCard}`}><SkeletonRows /></section>
      ) : products.length === 0 ? (
        <>
          <section className={`card ${ui.empty}`} aria-labelledby="empty-title">
            <div className={ui.illustration}><img src="/commerce/products-44.svg" alt="" width={44} height={44} /></div>
            <h3 id="empty-title">Add your first product</h3>
            <p className={`muted ${ui.emptyText}`}>List what you sell with a price. Shoppers see the full total before they pay with mobile money.</p>
            <div className={ui.emptyActions}>
              <Link href="/products/new" className={`${btnLink} ${btnPrimary}`}>Add product</Link>
              <Button variant="plain" onClick={() => setImporting(true)}>Import from a spreadsheet</Button>
            </div>
          </section>
          <DropTile onFiles={dropPhotos} />
        </>
      ) : (
        <>
          <div className={s.controls}>
            <div className={ui.tabs} role="tablist" aria-label="Filter products">
              <TabBtn id="all" tab={tab} set={setTab} label="All" count={products.length} />
              <TabBtn id="active" tab={tab} set={setTab} label="Active" count={products.filter((p) => p.state === "published").length} />
              <TabBtn id="low" tab={tab} set={setTab} label="Low stock" count={stats.low} />
              <TabBtn id="draft" tab={tab} set={setTab} label="Drafts" count={products.filter((p) => p.state === "draft").length} />
            </div>
            <div className={s.search}>
              <label className={ui.srOnly} htmlFor="product-search">Search products</label>
              <input id="product-search" className={ui.searchInput} type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>

          {collections && <CollectionChips collections={collections} active={collection} onPick={setCollection} onCreate={newCollection} />}

          {sold.length > 0 && <Mix sold={sold} />}

          <ul className={s.grid} aria-label="Products">
            {shown.map((p) => <ProductCard key={p.id} projectId={projectId} p={p} onDuplicate={() => duplicate(p)} />)}
            <li><DropTile onFiles={dropPhotos} /></li>
          </ul>
          {shown.length === 0 && (
            <div className={`card ${ui.tableEmpty}`} style={{ borderTop: 0 }}>
              <strong>{q ? `No products match “${q}”` : "Nothing here yet"}</strong>
              <span className="muted">{q ? "Try a different name." : "Change the filter to see your other products."}</span>
            </div>
          )}
        </>
      )}

      <CheckoutSetup settings={settings} onOpen={() => setShowSettings(true)} projectId={projectId} />

      {showSettings && (
        <SettingsDialog projectId={projectId} settings={settings} products={products ?? []} onClose={() => setShowSettings(false)}
          onSaved={(st, m, changedCurrency) => { setSettings(st); setShowSettings(false); flash(m); void refresh(); if (changedCurrency) void load(); }} />
      )}
      {importing && (
        <ImportDialog projectId={projectId} currency={currency} onClose={() => setImporting(false)}
          onDone={(n) => { setImporting(false); void load(); if (n) flash(`${n} product${n === 1 ? "" : "s"} imported as drafts.`); }} />
      )}
    </>
  );
}

function TabBtn({ id, tab, set, label, count }: { id: Tab; tab: Tab; set: (t: Tab) => void; label: string; count: number }) {
  return (
    <button type="button" role="tab" aria-selected={tab === id} className={ui.tab} onClick={() => set(id)}>
      {label}<span className={ui.count}>{count}</span>
    </button>
  );
}

function CollectionChips({ collections, active, onPick, onCreate }: { collections: Collection[]; active: string | null; onPick: (id: string | null) => void; onCreate: (name: string) => Promise<void> }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    await onCreate(n);
    setName(""); setAdding(false);
  }
  return (
    <div className={s.chips} role="group" aria-label="Collections">
      <span className={s.chipsLabel}>Collections</span>
      {collections.map((c) => (
        <button key={c.id} type="button" className={`chip ${s.chipSm}`} aria-pressed={active === c.id} onClick={() => onPick(active === c.id ? null : c.id)}>
          {c.name}{typeof c.productCount === "number" ? <span className="muted"> {c.productCount}</span> : null}
        </button>
      ))}
      {adding ? (
        <form onSubmit={submit} className="row" style={{ gap: 6 }}>
          <label className={ui.srOnly} htmlFor="new-collection">Collection name</label>
          <input id="new-collection" className={s.newInput} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" maxLength={60} autoFocus
            onKeyDown={(e) => { if (e.key === "Escape") { setAdding(false); setName(""); } }} />
          <Button type="submit" variant="secondary">Add</Button>
        </form>
      ) : (
        <button type="button" className={`chip ${s.chipSm}`} onClick={() => setAdding(true)}>+ New</button>
      )}
    </div>
  );
}

function Mix({ sold }: { sold: Product[] }) {
  const top = sold.slice(0, 5);
  const rest = sold.slice(5).reduce((n, p) => n + (p.soldThisMonth ?? 0), 0);
  const parts = [...top.map((p) => ({ name: p.name, n: p.soldThisMonth ?? 0 })), ...(rest > 0 ? [{ name: "Others", n: rest }] : [])];
  const total = parts.reduce((n, x) => n + x.n, 0);
  return (
    <section className={`card ${s.mix}`} aria-labelledby="mix-title">
      <div className={s.mixHead}>
        <h2 id="mix-title">This month's mix</h2>
        <span className="muted">{total.toLocaleString("en-GH")} units sold</span>
      </div>
      <div className={s.mixBar} role="img" aria-label={parts.map((x) => `${x.name}: ${x.n} sold`).join(", ")}>
        {parts.map((x, i) => <div key={x.name} className={`${s.mixSeg} ${s[`c${Math.min(i, 5)}`]}`} style={{ flex: x.n }} title={`${x.name}: ${x.n}`} />)}
      </div>
      <ul className={s.legend}>
        {parts.map((x, i) => (
          <li key={x.name}><span className={`${s.swatch} ${s[`c${Math.min(i, 5)}`]}`} aria-hidden="true" />{x.name} <span className="muted">{x.n}</span></li>
        ))}
      </ul>
    </section>
  );
}

const STATUS: Record<StatusKind, { label: string; tone: "success" | "warning" | "critical" | "neutral" }> = {
  active: { label: "Active", tone: "success" },
  low: { label: "Low stock", tone: "warning" },
  out: { label: "Out of stock", tone: "critical" },
  draft: { label: "Draft", tone: "neutral" },
  hidden: { label: "Hidden", tone: "neutral" },
};

function ProductCard({ projectId, p, onDuplicate }: { projectId: string; p: Product; onDuplicate: () => Promise<void> }) {
  const cover = useCoverUrl(projectId, p);
  const [busy, setBusy] = useState(false);
  const units = unitsOf(p);
  const kind = statusOf(p);
  const st = STATUS[kind];
  const variants = variantsSummary(p);
  const noPrice = p.state === "draft" && p.priceMinor === PLACEHOLDER_PRICE;
  const pct = units === null ? 0 : Math.min(1, units / Math.max(20, LOW_STOCK * 4));
  const tone = units === null ? "idle" : units === 0 ? "out" : units <= LOW_STOCK ? "low" : "ok";
  return (
    <li className={s.card}>
      <div className={s.cover}>
        {cover ? <img src={cover} alt="" loading="lazy" /> : <span className={s.initial} aria-hidden="true">{p.name.trim().charAt(0).toUpperCase() || "?"}</span>}
        <span className={s.statusBadge}><Badge tone={st.tone}>{st.label}</Badge></span>
        <div className={s.quick}>
          {kind === "low" || kind === "out" ? <Link href={`/products/${p.id}?focus=stock`} className={s.quickBtn} data-primary="true" aria-label={`Restock ${p.name}`}>Restock</Link> : null}
          <Link href={`/products/${p.id}`} className={s.quickBtn} aria-label={`Edit ${p.name}`}>Edit</Link>
          <button type="button" className={s.quickBtn} disabled={busy} aria-label={`Duplicate ${p.name}`} onClick={async () => { setBusy(true); await onDuplicate(); setBusy(false); }}>{busy ? "Copying…" : "Duplicate"}</button>
        </div>
      </div>
      <div className={s.cardBody}>
        <div className={s.nameRow}>
          <h3 className={s.cardName}><Link href={`/products/${p.id}`} title={p.name}>{p.name}</Link></h3>
          <span className={s.cardPrice}>{noPrice ? <span className="muted">Set a price</span> : formatMoney(p.priceMinor, p.currency)}</span>
        </div>
        {(variants || (p.soldThisMonth ?? 0) > 0) && (
          <div className={s.meta}>
            {variants && <span>{variants}</span>}
            {variants && (p.soldThisMonth ?? 0) > 0 && <span aria-hidden="true">·</span>}
            {(p.soldThisMonth ?? 0) > 0 && <span>{p.soldThisMonth} sold this month</span>}
          </div>
        )}
        <div className={s.meter}>
          <div className={s.meterTrack} role="img" aria-label={units === null ? "Stock not tracked" : `${units} left`}>
            <div className={s.meterFill} data-tone={tone} style={{ width: `${Math.max(units === null ? 0 : units > 0 ? 4 : 0, pct * 100)}%` }} />
          </div>
          <span className={s.meterText}>{units === null ? "Stock not tracked" : units === 0 ? "Out of stock" : `${units} left`}</span>
        </div>
      </div>
    </li>
  );
}

function DropTile({ onFiles }: { onFiles: (f: File[]) => Promise<void> }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  async function take(files: FileList | File[] | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    setBusy(true);
    try { await onFiles(list); } finally { setBusy(false); }
  }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); };
  return (
    <>
      <button type="button" className={s.dropTile} data-over={over} disabled={busy} onClick={() => ref.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <strong>{busy ? "Adding your photos…" : "Drop photos here"}</strong>
        <span>Each photo becomes a draft product. Or click to choose photos.</span>
      </button>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden aria-label="Choose product photos" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
    </>
  );
}

/* ---------- Checkout setup checklist ---------- */

function CheckoutSetup({ projectId, settings, onOpen }: { projectId: string; settings: StoreSettings; onOpen: () => void }) {
  const [freeChosen, setFreeChosen] = useState(false);
  useEffect(() => { setFreeChosen(localStorage.getItem(freeKey(projectId)) === "1"); }, [projectId, settings]);

  const currencyReady = !!settings?.currency?.trim();
  const momoReady = !!settings?.providerAccountRef;
  const delivery = settings ? toMinor(settings.deliveryChargeMinor) : 0n;
  const deliveryReady = !!settings && (delivery > 0n || freeChosen);
  const ready = [currencyReady, momoReady, deliveryReady].filter(Boolean).length;
  const cur = settings?.currency?.trim() || "GHS";
  const info = currencyInfo(cur);

  return (
    <section className="card" aria-labelledby="checkout-title">
      <div className={s.setupHead}>
        <h3 id="checkout-title" className={s.setupTitle}>Checkout setup</h3>
        <div className="spacer" />
        {settings?.checkoutPaused && <Badge tone="warning">Checkout paused</Badge>}
        <Badge tone={ready === 3 ? "success" : "warning"}>{ready === 3 ? "Ready to sell" : `${ready} of 3 ready`}</Badge>
      </div>
      <div className={s.setupRow}>
        <div className={s.setupText}>
          <span className={s.setupLabel}>Currency</span>
          <span className={s.setupSub}>{info.name} ({cur})</span>
        </div>
        <div className={s.setupActions}>
          {currencyReady ? <><Button variant="plain" onClick={onOpen} aria-label="Change currency">Change</Button><Badge tone="success">Ready</Badge></>
            : <Button variant="secondary" onClick={onOpen}>Set up</Button>}
        </div>
      </div>
      <div className={s.setupRow}>
        <div className={s.setupText}>
          <span className={s.setupLabel}>Mobile money</span>
          <span className={s.setupSub}>{momoReady ? `Connected to ${providerName(settings?.provider)} (${settings!.providerAccountRef})` : "Connect a payment provider to accept MoMo"}</span>
        </div>
        <div className={s.setupActions}>
          {momoReady ? <><Button variant="plain" onClick={onOpen} aria-label="Manage mobile money">Manage</Button><Badge tone="success">Connected</Badge></>
            : <Button variant="secondary" onClick={onOpen}>Connect</Button>}
        </div>
      </div>
      <div className={s.setupRow}>
        <div className={s.setupText}>
          <span className={s.setupLabel}>Delivery charge</span>
          <span className={s.setupSub}>{deliveryReady ? (delivery > 0n ? `Flat fee of ${formatMoney(delivery.toString(), cur)} per order` : "Free delivery") : "Set a flat fee or free delivery"}</span>
        </div>
        <div className={s.setupActions}>
          {deliveryReady ? <><Button variant="plain" onClick={onOpen} aria-label="Change delivery charge">Change</Button><Badge tone="success">Ready</Badge></>
            : <Button variant="secondary" onClick={onOpen}>Set up</Button>}
        </div>
      </div>
    </section>
  );
}

function providerName(p?: string | null) {
  return !p || p === "paystack" ? "Paystack" : p;
}

/* ---------- Store settings dialog ---------- */

function SettingsDialog({ projectId, settings, products, onClose, onSaved }: {
  projectId: string; settings: StoreSettings; products: Product[]; onClose: () => void; onSaved: (s: StoreSettings, message: string, changedCurrency: boolean) => void;
}) {
  const current = settings?.currency?.trim() || "GHS";
  const delivery0 = settings ? toMinor(settings.deliveryChargeMinor) : 0n;
  const [currency, setCurrency] = useState<string>(CURRENCIES.some((c) => c.code === current) ? current : "GHS");
  const [mode, setMode] = useState<"flat" | "free">(settings && delivery0 === 0n ? "free" : "flat");
  const [fee, setFee] = useState(delivery0 > 0n ? minorToCedis(delivery0) : "");
  const [acct, setAcct] = useState(settings?.providerAccountRef ?? "");
  const [taxes, setTaxes] = useState<{ label: string; percent: string }[]>(
    (settings?.taxRulesJson ?? []).map((t) => ({ label: t.label, percent: String(t.basisPoints / 100) })),
  );
  const [paused, setPaused] = useState(!!settings?.checkoutPaused);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ fee?: string; acct?: string; tax?: string }>({});

  const info = currencyInfo(currency);
  const currencyChanged = !!settings && currency !== current;
  const affected = products.filter((p) => p.currency !== currency).length;

  async function save(force = false) {
    const errs: typeof fieldErrors = {};
    let feeMinor = 0n;
    if (mode === "flat") {
      const m = parseMajor(fee);
      if (m === null || m <= 0n) errs.fee = "Enter a fee above zero, like 15 or 15.50. Or choose free delivery.";
      else feeMinor = m;
    }
    const a = acct.trim();
    if (a && a !== (settings?.providerAccountRef ?? "") && !/^ACCT_[A-Za-z0-9]+$/.test(a)) errs.acct = "Enter your Paystack subaccount code. It starts with ACCT_, like ACCT_8f4s1eq7ml6rlzj";
    const rules: TaxRule[] = [];
    for (const t of taxes) {
      if (!t.label.trim() && !t.percent.trim()) continue;
      const pct = Number(t.percent);
      if (!t.label.trim() || !Number.isFinite(pct) || pct < 0 || pct > 100) { errs.tax = "Give each tax a name and a percentage between 0 and 100."; break; }
      rules.push({ label: t.label.trim(), basisPoints: Math.round(pct * 100) });
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    if (currencyChanged && affected > 0 && !force) { setConfirming(true); return; }

    setBusy(true); setError("");
    try {
      const patch: Record<string, unknown> = { currency, deliveryChargeMinor: feeMinor.toString(), taxRules: rules };
      if (a) { patch.provider = "paystack"; patch.providerAccountRef = a; }
      let st = await api<StoreSettings>(`/projects/${projectId}/store`, { method: "PATCH", body: JSON.stringify(patch) });
      if (currencyChanged && affected > 0) {
        const todo = products.filter((p) => p.currency !== currency);
        await Promise.all(todo.map((p) => api(`/projects/${projectId}/products/${p.id}`, { method: "PATCH", body: JSON.stringify({ currency }) })));
      }
      if (paused !== !!settings?.checkoutPaused) {
        st = await api<StoreSettings>(`/projects/${projectId}/store/pause`, { method: "POST", body: JSON.stringify({ paused }) });
      }
      try { localStorage.setItem(freeKey(projectId), mode === "free" ? "1" : "0"); } catch { /* ignore */ }
      onSaved(st, "Store settings saved.", currencyChanged);
    } catch (e) {
      setError(errMsg(e, "We couldn't save your store settings."));
      setConfirming(false);
      setBusy(false);
    }
  }

  if (confirming) {
    return (
      <Dialog title={`Change to ${info.name}?`} width={480} onClose={() => setConfirming(false)}
        footer={<><Button variant="secondary" onClick={() => setConfirming(false)}>Go back</Button><Button onClick={() => void save(true)} disabled={busy}>{busy ? "Changing…" : `Change to ${currency}`}</Button></>}>
        <p>{affected} product{affected === 1 ? "" : "s"} will switch from {current} to {currency}. The numbers stay the same, so check your prices afterwards. Past orders keep the currency they were paid in.</p>
        {!info.payable && <div className={s.warnNote}>Shoppers can see prices in this currency but can't pay online yet.</div>}
        {error && <ErrorNote>{error}</ErrorNote>}
      </Dialog>
    );
  }

  return (
    <Dialog title="Store settings" description="Currency, delivery, payments and taxes for your store." width={600} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button></>}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className={s.settings}>
        <section className={s.group}>
          <h4>Currency</h4>
          <label className={ui.label}>
            <span className={ui.srOnly}>Currency</span>
            <select className={ui.select} value={currency} onChange={(e) => setCurrency(e.target.value)} aria-describedby="cur-note">
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} · {c.name} ({c.code})</option>)}
            </select>
          </label>
          <div id="cur-note" className="stack" style={{ gap: 8 }}>
            {!info.payable && <div className={s.warnNote} role="status">Shoppers can see prices in this currency but can't pay online yet.</div>}
            {currencyChanged && affected > 0 && <p className="muted" style={{ fontSize: 12 }}>You'll be asked to confirm, because your {affected} product{affected === 1 ? "" : "s"} will change currency too.</p>}
          </div>
        </section>

        <section className={s.group}>
          <h4>Delivery charge</h4>
          <p className="muted" style={{ fontSize: 13 }}>Added to every order at checkout, so shoppers see the full total before they pay.</p>
          <div role="radiogroup" aria-label="Delivery charge" className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <button type="button" role="radio" aria-checked={mode === "flat"} className="chip" onClick={() => setMode("flat")}>Flat fee</button>
            <button type="button" role="radio" aria-checked={mode === "free"} className="chip" onClick={() => setMode("free")}>Free delivery</button>
          </div>
          {mode === "flat" && <Field label={`Fee per order (${currency})`} inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="15.00" error={fieldErrors.fee} />}
        </section>

        <section className={s.group}>
          <h4>Mobile money</h4>
          <Field label="Paystack subaccount code" value={acct} onChange={(e) => setAcct(e.target.value)} placeholder="ACCT_xxxxxxxxxxxx" error={fieldErrors.acct}
            helper="Krepton takes MoMo payments through Paystack and pays them into your account. We never see your Paystack password." autoComplete="off" spellCheck={false} />
        </section>

        <section className={s.group}>
          <h4>Taxes and levies</h4>
          <p className="muted" style={{ fontSize: 13 }}>Optional. Add VAT or levies you charge. Shoppers see each one at checkout.</p>
          {taxes.map((t, i) => (
            <div key={i} className={s.taxRow}>
              <input aria-label={`Tax ${i + 1} name`} placeholder="VAT" value={t.label} onChange={(e) => setTaxes((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} maxLength={40} />
              <input aria-label={`Tax ${i + 1} percent`} placeholder="15" inputMode="decimal" value={t.percent} onChange={(e) => setTaxes((l) => l.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} />
              <Button type="button" variant="plain" aria-label={`Remove tax ${i + 1}`} onClick={() => setTaxes((l) => l.filter((_, j) => j !== i))}>Remove</Button>
            </div>
          ))}
          {fieldErrors.tax && <span className={s.errText}>{fieldErrors.tax}</span>}
          <div><Button type="button" variant="secondary" onClick={() => setTaxes((l) => [...l, { label: "", percent: "" }])}>Add a tax</Button></div>
        </section>

        <section className={s.group}>
          <h4>Checkout</h4>
          <label className={s.switchRow}>
            <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} />
            <span>Pause checkout. Shoppers can still browse, and see how to reach you.</span>
          </label>
        </section>
      </div>
    </Dialog>
  );
}

/* ---------- CSV import ---------- */

type ImportRow = { line: number; name: string; price: string; description: string; minor: bigint | null; error?: string };

function ImportDialog({ projectId, currency, onClose, onDone }: { projectId: string; currency: string; onClose: () => void; onDone: (created: number) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number; failed: { name: string; reason: string }[] } | null>(null);
  const cur = currency;
  const valid = rows?.filter((r) => !r.error) ?? [];
  const running = !!progress && progress.done < progress.total;
  const finished = !!progress && progress.done === progress.total;

  async function onFile(file: File | undefined) {
    setFileError(""); setRows(null); setProgress(null);
    if (!file) return;
    setFileName(file.name);
    if (file.size > 1_000_000) { setFileError("That file is over 1 MB. Split it into smaller files."); return; }
    const text = await file.text();
    const all = parseCsv(text);
    if (!all.length) { setFileError("That file is empty."); return; }
    const head = all[0]!.map((h) => h.trim().toLowerCase());
    const hasHeader = head.includes("name") || head.includes("price");
    const idx = hasHeader
      ? { name: head.indexOf("name"), price: head.findIndex((h) => h.startsWith("price")), description: head.indexOf("description") }
      : { name: 0, price: 1, description: 2 };
    if (idx.name < 0 || idx.price < 0) { setFileError("We need a name column and a price column. Download the template to see the layout."); return; }
    const body = hasHeader ? all.slice(1) : all;
    if (body.length > 500) { setFileError("You can import up to 500 products at a time."); return; }
    setRows(body.map((r, i) => {
      const name = (r[idx.name] ?? "").trim();
      const price = (r[idx.price] ?? "").trim();
      const description = idx.description >= 0 ? (r[idx.description] ?? "").trim() : "";
      const minor = cedisToMinor(price);
      const error = !name ? "Missing name" : minor === null ? "Price must be a number above zero" : description.length > 2000 ? "Description is too long" : undefined;
      return { line: i + (hasHeader ? 2 : 1), name, price, description, minor, error };
    }));
  }

  async function run() {
    const total = valid.length;
    const failed: { name: string; reason: string }[] = [];
    setProgress({ done: 0, total, failed });
    for (let i = 0; i < valid.length; i++) {
      const r = valid[i]!;
      try {
        await api(`/projects/${projectId}/products`, { method: "POST", body: JSON.stringify({ name: r.name, description: r.description || undefined, priceMinor: r.minor!.toString(), currency: cur, availability: "available", state: "draft" }) });
      } catch (e) {
        failed.push({ name: r.name, reason: errMsg(e) });
      }
      setProgress({ done: i + 1, total, failed: [...failed] });
    }
  }

  const created = progress ? progress.done - progress.failed.length : 0;

  return (
    <Dialog title="Import from a spreadsheet" width={640} onClose={() => (finished ? onDone(created) : running ? undefined : onClose())}
      description={<>Save your sheet as CSV with the columns <strong>name</strong>, <strong>price</strong> and optional <strong>description</strong>. Prices are in {currencyInfo(cur).name} ({cur}). Products come in as drafts so you can check them before shoppers see them.</>}
      footer={finished
        ? <Button onClick={() => onDone(created)}>Done</Button>
        : <><Button variant="secondary" onClick={onClose} disabled={running}>Cancel</Button>
            <Button onClick={run} disabled={!valid.length || running}>{running ? `Importing ${progress!.done} of ${progress!.total}…` : `Import ${valid.length || ""} product${valid.length === 1 ? "" : "s"}`}</Button></>}>
      <div className={s.drop}>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <Button variant="secondary" type="button" onClick={() => fileRef.current?.click()} disabled={running}>Choose CSV file</Button>
          <span className="muted">{fileName || "No file chosen"}</span>
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden aria-label="CSV file" onChange={(e) => void onFile(e.target.files?.[0])} />
        <button type="button" className={ui.linkBtn}
          onClick={() => downloadCsv("krepton-products-template.csv", [["name", "price", "description"], ["Jollof rice with chicken", "45.00", "Party-size pack, serves one"], ["Sobolo (500ml)", "10", ""]])}>
          Download the template
        </button>
      </div>
      {fileError && <ErrorNote>{fileError}</ErrorNote>}
      {rows && (
        <>
          <p aria-live="polite">
            <strong>{valid.length} ready to import</strong>
            {rows.length - valid.length > 0 && <span className="muted">, {rows.length - valid.length} with problems will be skipped</span>}
          </p>
          <div className={s.previewWrap}>
            <table className={`table ${s.preview}`}>
              <thead><tr><th scope="col">Row</th><th scope="col">Name</th><th scope="col">Price</th><th scope="col">Description</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className={r.error ? s.rowError : undefined}>
                    <td>{r.line}</td>
                    <td>{r.name || "—"}{r.error && <div className={s.errText}>{r.error}</div>}</td>
                    <td>{r.minor !== null ? formatMoney(r.minor.toString(), cur) : r.price || "—"}</td>
                    <td className="muted" style={{ whiteSpace: "normal" }}>{r.description || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {progress && (
        <div className="stack" style={{ gap: 8 }} aria-live="polite">
          <ProgressBar value={progress.total ? progress.done / progress.total : 1} height={6} />
          {finished && <p>{created} imported{progress.failed.length ? `, ${progress.failed.length} failed` : ""}.</p>}
          {progress.failed.map((f, i) => <p key={i} className={s.errText}>{f.name}: {f.reason}</p>)}
        </div>
      )}
    </Dialog>
  );
}
