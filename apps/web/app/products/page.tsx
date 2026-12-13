"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { ProgressBar } from "@/components/ProgressBar";
import { api } from "@/lib/api";
import { formatMinor } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace";
import { cedisToMinor, downloadCsv, minorToCedis, parseCsv } from "../_commerce/csv";
import { Dialog, ErrorNote, GateCard, SkeletonRows, errMsg } from "../_commerce/Dialog";
import ui from "../_commerce/ui.module.css";
import s from "./products.module.css";

type Product = {
  id: string;
  name: string;
  description: string | null;
  priceMinor: string;
  currency: string;
  availability: "available" | "unavailable";
  state: "draft" | "published" | "removed";
};
type StoreSettings = {
  currency: string;
  deliveryChargeMinor: string;
  provider: string | null;
  providerAccountRef: string | null;
  checkoutEnabled: boolean;
} | null;

const CURRENCIES: Record<string, string> = { GHS: "Ghana cedi (GHS)", USD: "US dollar (USD)" };
const freeKey = (projectId: string) => `krepton.freeDelivery.${projectId}`;

/** Figma screen 7 "Products (empty state)" (KRE-SHP-01, SHP-06). */
export default function ProductsPage() {
  return (
    <AppShell active="Products">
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

function Header({ onAdd }: { onAdd?: () => void }) {
  return (
    <div className={ui.header}>
      <h2>Products</h2>
      <div className={ui.headerActions}>
        {onAdd ? <Button onClick={onAdd}>Add product</Button> : <Button disabled title="Products need a store project">Add product</Button>}
      </div>
    </div>
  );
}

function Store({ projectId }: { projectId: string }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [settings, setSettings] = useState<StoreSettings>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [removing, setRemoving] = useState<Product | null>(null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [p, st] = await Promise.all([
        api<Product[]>(`/projects/${projectId}/products`),
        api<StoreSettings>(`/projects/${projectId}/store`).catch(() => null),
      ]);
      setProducts(p);
      setSettings(st);
    } catch (e) {
      setError(errMsg(e, "We couldn't load your products."));
      setProducts([]);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const currency = settings?.currency?.trim() || "GHS";
  const flash = (m: string) => { setNotice(m); setTimeout(() => setNotice(""), 4000); };

  return (
    <>
      <Header onAdd={() => setEditing("new")} />
      {notice && <div role="status" className={ui.successNote}>{notice}</div>}
      {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}

      {products === null ? (
        <section className={`card ${ui.tableCard}`}><SkeletonRows /></section>
      ) : products.length === 0 ? (
        <section className={`card ${ui.empty}`} aria-labelledby="empty-title">
          <div className={ui.illustration}><img src="/commerce/products-44.svg" alt="" width={44} height={44} /></div>
          <h3 id="empty-title">Add your first product</h3>
          <p className={`muted ${ui.emptyText}`}>List what you sell with a price in cedis. Shoppers see the full total before they pay with mobile money.</p>
          <div className={ui.emptyActions}>
            <Button onClick={() => setEditing("new")}>Add product</Button>
            <Button variant="plain" onClick={() => setImporting(true)}>Import from a spreadsheet</Button>
          </div>
        </section>
      ) : (
        <ProductTable products={products} onEdit={setEditing} onRemove={setRemoving} onImport={() => setImporting(true)} />
      )}

      <CheckoutSetup projectId={projectId} settings={settings} onSaved={(st, m) => { setSettings(st); flash(m); }} />

      {editing && (
        <ProductForm projectId={projectId} currency={currency} product={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(p, isNew) => {
            setEditing(null);
            setProducts((list) => {
              const rest = (list ?? []).filter((x) => x.id !== p.id);
              return [...rest, p].sort((a, b) => a.name.localeCompare(b.name));
            });
            flash(isNew ? `${p.name} added.` : `${p.name} saved.`);
          }} />
      )}
      {removing && (
        <RemoveDialog projectId={projectId} product={removing} onClose={() => setRemoving(null)}
          onRemoved={() => {
            setProducts((list) => (list ?? []).filter((x) => x.id !== removing.id));
            flash(`${removing.name} removed. Past orders keep their details.`);
            setRemoving(null);
          }} />
      )}
      {importing && (
        <ImportDialog projectId={projectId} currency={currency} onClose={() => setImporting(false)}
          onDone={(n) => { setImporting(false); void load(); if (n) flash(`${n} product${n === 1 ? "" : "s"} imported as drafts.`); }} />
      )}
    </>
  );
}

function ProductTable({ products, onEdit, onRemove, onImport }: { products: Product[]; onEdit: (p: Product) => void; onRemove: (p: Product) => void; onImport: () => void }) {
  const [q, setQ] = useState("");
  const shown = products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className={`card ${ui.tableCard}`} aria-label="Products">
      <div className={ui.toolbar}>
        <span className={ui.strong} style={{ padding: "6px 8px" }}>{products.length} product{products.length === 1 ? "" : "s"}</span>
        <div className={ui.toolbarEnd}>
          <label className={ui.srOnly} htmlFor="product-search">Search products</label>
          <input id="product-search" className={ui.searchInput} type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button variant="plain" onClick={onImport}>Import from a spreadsheet</Button>
        </div>
      </div>
      <div className={ui.scroll}>
        <table className={`table ${ui.dataTable}`}>
          <thead>
            <tr><th scope="col">Product</th><th scope="col">Price</th><th scope="col">Availability</th><th scope="col">Status</th><th scope="col"><span className={ui.srOnly}>Actions</span></th></tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} onClick={() => onEdit(p)}>
                <td>
                  <div className={s.name}>
                    <button type="button" className={ui.rowBtn} onClick={(e) => { e.stopPropagation(); onEdit(p); }}>{p.name}</button>
                    {p.description && <span className={s.desc}>{p.description}</span>}
                  </div>
                </td>
                <td>{formatMinor(p.priceMinor, p.currency)}</td>
                <td>{p.availability === "available" ? <Badge tone="success">Available</Badge> : <Badge tone="neutral">Unavailable</Badge>}</td>
                <td>{p.state === "published" ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Draft</Badge>}</td>
                <td className={s.actionsCell} onClick={(e) => e.stopPropagation()}>
                  <div className={s.actions}>
                    <Button variant="plain" onClick={() => onEdit(p)} aria-label={`Edit ${p.name}`}>Edit</Button>
                    <Button variant="plain" className={ui.dangerBtn} onClick={() => onRemove(p)} aria-label={`Remove ${p.name}`}>Remove</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <div className={ui.tableEmpty}><strong>No products match “{q}”</strong><span className="muted">Try a different name.</span></div>}
      </div>
    </section>
  );
}

function ProductForm({ projectId, currency, product, onClose, onSaved }: {
  projectId: string; currency: string; product: Product | null; onClose: () => void; onSaved: (p: Product, isNew: boolean) => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product ? minorToCedis(product.priceMinor) : "");
  const [availability, setAvailability] = useState<Product["availability"]>(product?.availability ?? "available");
  const [state, setState] = useState<"draft" | "published">(product?.state === "published" ? "published" : "draft");
  const [errors, setErrors] = useState<{ name?: string; price?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const cur = product?.currency ?? (currency === "USD" ? "USD" : "GHS");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const minor = cedisToMinor(price);
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter a product name";
    if (minor === null) next.price = cur === "GHS" ? "Enter a price above zero in cedis, like 45 or 45.50" : "Enter a price above zero, like 12 or 12.50";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    const body = JSON.stringify({ name: name.trim(), description: description.trim() || undefined, priceMinor: minor!.toString(), currency: cur, availability, state });
    try {
      const saved = product
        ? await api<Product>(`/projects/${projectId}/products/${product.id}`, { method: "PATCH", body })
        : await api<Product>(`/projects/${projectId}/products`, { method: "POST", body });
      onSaved(saved, !product);
    } catch (err) {
      setErrors({ form: errMsg(err, "We couldn't save this product.") });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Dialog title={product ? "Edit product" : "Add product"} description="Shoppers see this name, price and description on your store." onClose={onClose}
        footer={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : product ? "Save changes" : "Add product"}</Button></>}>
        {errors.form && <ErrorNote>{errors.form}</ErrorNote>}
        <div className={s.formGrid}>
          <div className={s.full}><Field label="Name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} placeholder="Jollof rice with chicken" autoFocus maxLength={200} /></div>
          <label className={`${ui.label} ${s.full}`}>
            Description <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>Optional</span>
            <textarea className={ui.textarea} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="What's included, sizes, how it's made" />
          </label>
          <Field label={`Price (${cur})`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} error={errors.price} placeholder="45.00" helper="Shoppers pay this plus delivery." />
          <label className={ui.label}>
            Availability
            <select className={ui.select} value={availability} onChange={(e) => setAvailability(e.target.value as Product["availability"])}>
              <option value="available">Available</option>
              <option value="unavailable">Unavailable (sold out)</option>
            </select>
          </label>
          <label className={`${ui.label} ${s.full}`}>
            Show on store
            <select className={ui.select} value={state} onChange={(e) => setState(e.target.value as "draft" | "published")}>
              <option value="draft">Draft: only you can see it</option>
              <option value="published">Published: shoppers can see and buy it</option>
            </select>
          </label>
        </div>
      </Dialog>
    </form>
  );
}

function RemoveDialog({ projectId, product, onClose, onRemoved }: { projectId: string; product: Product; onClose: () => void; onRemoved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setBusy(true);
    try {
      await api(`/projects/${projectId}/products/${product.id}`, { method: "DELETE" });
      onRemoved();
    } catch (e) {
      setError(errMsg(e, "We couldn't remove this product."));
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Remove ${product.name}?`} width={460} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Keep it</Button><Button onClick={remove} disabled={busy}>{busy ? "Removing…" : "Remove product"}</Button></>}>
      <p className="muted">Shoppers won't see it any more. Orders that already include it keep their name and price.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
    </Dialog>
  );
}

type ImportRow = { line: number; name: string; price: string; description: string; minor: bigint | null; error?: string };

function ImportDialog({ projectId, currency, onClose, onDone }: { projectId: string; currency: string; onClose: () => void; onDone: (created: number) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number; failed: { name: string; reason: string }[] } | null>(null);
  const cur = currency === "USD" ? "USD" : "GHS";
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
      description={<>Save your sheet as CSV with the columns <strong>name</strong>, <strong>price</strong> and optional <strong>description</strong>. Prices are in {cur === "GHS" ? "cedis" : "dollars"}. Products come in as drafts so you can check them before shoppers see them.</>}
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
                    <td>{r.minor !== null ? formatMinor(r.minor, cur) : r.price || "—"}</td>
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

function CheckoutSetup({ projectId, settings, onSaved }: { projectId: string; settings: StoreSettings; onSaved: (s: StoreSettings, message: string) => void }) {
  const [open, setOpen] = useState<"currency" | "momo" | "delivery" | null>(null);
  const [freeChosen, setFreeChosen] = useState(false);
  useEffect(() => { setFreeChosen(localStorage.getItem(freeKey(projectId)) === "1"); }, [projectId]);

  const currencyReady = !!settings?.currency?.trim();
  const momoReady = !!settings?.providerAccountRef;
  const delivery = settings ? BigInt(settings.deliveryChargeMinor || "0") : 0n;
  const deliveryReady = !!settings && (delivery > 0n || freeChosen);
  const ready = [currencyReady, momoReady, deliveryReady].filter(Boolean).length;
  const cur = settings?.currency?.trim() || "GHS";

  return (
    <section className="card" aria-labelledby="checkout-title">
      <div className={s.setupHead}>
        <h3 id="checkout-title" className={s.setupTitle}>Checkout setup</h3>
        <div className="spacer" />
        <Badge tone={ready === 3 ? "success" : "warning"}>{ready === 3 ? "Ready to sell" : `${ready} of 3 ready`}</Badge>
      </div>
      <div className={s.setupRow}>
        <div className={s.setupText}>
          <span className={s.setupLabel}>Currency</span>
          <span className={s.setupSub}>{CURRENCIES[cur] ?? cur}</span>
        </div>
        <div className={s.setupActions}>
          {currencyReady ? <><Button variant="plain" onClick={() => setOpen("currency")} aria-label="Change currency">Change</Button><Badge tone="success">Ready</Badge></>
            : <Button variant="secondary" onClick={() => setOpen("currency")}>Set up</Button>}
        </div>
      </div>
      <div className={s.setupRow}>
        <div className={s.setupText}>
          <span className={s.setupLabel}>Mobile money</span>
          <span className={s.setupSub}>{momoReady ? `Connected to ${providerName(settings?.provider)} (${settings!.providerAccountRef})` : "Connect a payment provider to accept MoMo"}</span>
        </div>
        <div className={s.setupActions}>
          {momoReady ? <><Button variant="plain" onClick={() => setOpen("momo")} aria-label="Manage mobile money">Manage</Button><Badge tone="success">Connected</Badge></>
            : <Button variant="secondary" onClick={() => setOpen("momo")}>Connect</Button>}
        </div>
      </div>
      <div className={s.setupRow}>
        <div className={s.setupText}>
          <span className={s.setupLabel}>Delivery charge</span>
          <span className={s.setupSub}>{deliveryReady ? (delivery > 0n ? `Flat fee of ${formatMinor(delivery, cur)} per order` : "Free delivery") : "Set a flat fee or free delivery"}</span>
        </div>
        <div className={s.setupActions}>
          {deliveryReady ? <><Button variant="plain" onClick={() => setOpen("delivery")} aria-label="Change delivery charge">Change</Button><Badge tone="success">Ready</Badge></>
            : <Button variant="secondary" onClick={() => setOpen("delivery")}>Set up</Button>}
        </div>
      </div>

      {open === "currency" && <CurrencyDialog projectId={projectId} current={cur} onClose={() => setOpen(null)} onSaved={(st) => { setOpen(null); onSaved(st, "Currency saved."); }} />}
      {open === "momo" && <MomoDialog projectId={projectId} settings={settings} onClose={() => setOpen(null)} onSaved={(st) => { setOpen(null); onSaved(st, "Mobile money connected. Shoppers can now pay at checkout."); }} />}
      {open === "delivery" && (
        <DeliveryDialog projectId={projectId} currency={cur} current={settings ? delivery : null} onClose={() => setOpen(null)}
          onSaved={(st, free) => {
            localStorage.setItem(freeKey(projectId), free ? "1" : "0");
            setFreeChosen(free);
            setOpen(null);
            onSaved(st, "Delivery charge saved.");
          }} />
      )}
    </section>
  );
}

function providerName(p?: string | null) {
  return !p || p === "paystack" ? "Paystack" : p;
}

async function saveStore(projectId: string, patch: Record<string, string>) {
  return api<StoreSettings>(`/projects/${projectId}/store`, { method: "PATCH", body: JSON.stringify(patch) });
}

function CurrencyDialog({ projectId, current, onClose, onSaved }: { projectId: string; current: string; onClose: () => void; onSaved: (s: StoreSettings) => void }) {
  const [value, setValue] = useState(current in CURRENCIES ? current : "GHS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    try { onSaved(await saveStore(projectId, { currency: value })); } catch (e) { setError(errMsg(e)); setBusy(false); }
  }
  return (
    <Dialog title="Currency" description="The currency shoppers see and pay in. Mobile money payments are in cedis." width={460} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button></>}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <label className={ui.label}>
        Currency
        <select className={ui.select} value={value} onChange={(e) => setValue(e.target.value)}>
          {Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {value !== current && <p className="muted" style={{ fontSize: 12 }}>Existing products keep the currency they were added with. Edit them to change it.</p>}
    </Dialog>
  );
}

function MomoDialog({ projectId, settings, onClose, onSaved }: { projectId: string; settings: StoreSettings; onClose: () => void; onSaved: (s: StoreSettings) => void }) {
  const [ref, setRef] = useState(settings?.providerAccountRef ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  async function save() {
    const v = ref.trim();
    if (!/^ACCT_[A-Za-z0-9]+$/.test(v)) { setFieldError("Enter your Paystack subaccount code. It starts with ACCT_, like ACCT_8f4s1eq7ml6rlzj"); return; }
    setFieldError("");
    setBusy(true);
    try { onSaved(await saveStore(projectId, { provider: "paystack", providerAccountRef: v })); } catch (e) { setError(errMsg(e)); setBusy(false); }
  }
  return (
    <Dialog title="Connect mobile money" width={560} onClose={onClose}
      description="Krepton takes MoMo payments through Paystack and pays them into your account. Payments only show as Paid once Paystack confirms them."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? "Connecting…" : settings?.providerAccountRef ? "Save" : "Connect"}</Button></>}>
      <div className={ui.infoNote}>
        <img src="/commerce/info.svg" alt="" width={18} height={18} />
        <div>
          <strong>What you need</strong>
          <ol style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            <li>A Paystack business account with your Ghana Card and business details verified.</li>
            <li>A subaccount for this store with your MoMo number or bank account as the payout.</li>
            <li>The subaccount code from Paystack (Settings, Subaccounts). Paste it below.</li>
          </ol>
        </div>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Field label="Paystack subaccount code" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="ACCT_xxxxxxxxxxxx" error={fieldError}
        helper="We use this to send each payment to you. We never see your Paystack password." autoComplete="off" spellCheck={false} />
    </Dialog>
  );
}

function DeliveryDialog({ projectId, currency, current, onClose, onSaved }: { projectId: string; currency: string; current: bigint | null; onClose: () => void; onSaved: (s: StoreSettings, free: boolean) => void }) {
  const [mode, setMode] = useState<"flat" | "free">(current !== null && current === 0n ? "free" : "flat");
  const [fee, setFee] = useState(current && current > 0n ? minorToCedis(current) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  async function save() {
    let minor = 0n;
    if (mode === "flat") {
      const m = cedisToMinor(fee);
      if (m === null) { setFieldError("Enter a fee above zero, like 15 or 15.50. Or choose free delivery."); return; }
      minor = m;
    }
    setFieldError("");
    setBusy(true);
    try { onSaved(await saveStore(projectId, { deliveryChargeMinor: minor.toString() }), mode === "free"); } catch (e) { setError(errMsg(e)); setBusy(false); }
  }
  return (
    <Dialog title="Delivery charge" description="Added to every order at checkout, so shoppers see the full total before they pay." width={480} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button></>}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div role="radiogroup" aria-label="Delivery charge" className="row" style={{ flexWrap: "wrap", gap: 8 }}>
        <button type="button" role="radio" aria-checked={mode === "flat"} className="chip" onClick={() => setMode("flat")}>Flat fee</button>
        <button type="button" role="radio" aria-checked={mode === "free"} className="chip" onClick={() => setMode("free")}>Free delivery</button>
      </div>
      {mode === "flat"
        ? <Field label={`Fee per order (${currency})`} inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="15.00" error={fieldError} autoFocus />
        : <p className="muted">Shoppers won't pay anything extra for delivery.</p>}
    </Dialog>
  );
}
