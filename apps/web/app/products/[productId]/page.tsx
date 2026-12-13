"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { currencyInfo, formatMoney, parseMajor } from "@/lib/currency";
import { useWorkspace } from "@/lib/workspace";
import { minorToCedis } from "../../_commerce/csv";
import { Dialog, ErrorNote, GateCard, SkeletonRows, errMsg } from "../../_commerce/Dialog";
import {
  PLACEHOLDER_PRICE, assetLink, loadCollections, toMinor, uploadPhoto,
  type Collection, type Product, type StoreSettings,
} from "../../_commerce/products";
import ui from "../../_commerce/ui.module.css";
import s from "./product.module.css";

type VRow = { key: string; id?: string; name: string; stock: string; delta: string };
type Photo = { key: string; assetId: string; url: string | null };
type Form = {
  name: string; description: string; price: string; cost: string; state: "draft" | "published";
  trackStock: boolean; stock: string; optionName: string; variants: VRow[]; photos: Photo[]; collectionIds: string[];
};

let keySeq = 0;
const newKey = () => `k${++keySeq}`;

/** "-5", "+2.50", "" (none) to signed minor units; null if it isn't a number. */
function parseDelta(input: string): bigint | null {
  const t = input.trim();
  if (!t) return 0n;
  const neg = t.startsWith("-");
  const m = parseMajor(t.replace(/^[+-]\s*/, ""));
  return m === null ? null : neg ? -m : m;
}
function deltaText(v: string | number | null | undefined): string {
  const n = toMinor(v);
  if (n === 0n) return "";
  return `${n < 0n ? "-" : ""}${minorToCedis(n < 0n ? -n : n)}`;
}

const blank: Form = { name: "", description: "", price: "", cost: "", state: "draft", trackStock: false, stock: "0", optionName: "", variants: [], photos: [], collectionIds: [] };

function formFrom(p: Product): Form {
  const photos: Photo[] = p.images?.length
    ? [...p.images].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((i) => ({ key: newKey(), assetId: i.assetId, url: i.url ?? null }))
    : p.imageAssetId ? [{ key: newKey(), assetId: p.imageAssetId, url: null }] : [];
  return {
    name: p.name,
    description: p.description ?? "",
    price: p.state === "draft" && p.priceMinor === PLACEHOLDER_PRICE ? "" : minorToCedis(p.priceMinor),
    cost: p.costMinor ? minorToCedis(p.costMinor) : "",
    state: p.state === "published" ? "published" : "draft",
    trackStock: typeof p.stock === "number",
    stock: typeof p.stock === "number" ? String(p.stock) : "0",
    optionName: p.variants?.[0]?.optionName ?? "",
    variants: (p.variants ?? []).map((v) => ({ key: newKey(), id: v.id, name: v.name, stock: String(v.stock ?? 0), delta: deltaText(v.priceDeltaMinor) })),
    photos,
    collectionIds: (p.collections ?? []).map((c) => c.id),
  };
}

export default function ProductEditPage() {
  return (
    <AppShell active="Products" width={1100}>
      <Content />
    </AppShell>
  );
}

function Content() {
  const { project, loading } = useWorkspace();
  if (loading) return <section className={`card ${ui.tableCard}`}><SkeletonRows /></section>;
  if (!project || project.type !== "store") {
    return (
      <GateCard icon="/commerce/products-44.svg" title={project ? `${project.name} doesn't have a store` : "Start a project first"}
        body="Products belong to a site with a store."
        action={<Link href={project ? "/products" : "/welcome"} className={ui.linkBtn}>{project ? "Back to products" : "Choose what to launch"}</Link>} />
    );
  }
  return <Editor projectId={project.id} subdomain={project.address?.subdomain ?? null} live={project.status === "live"} />;
}

function Editor({ projectId, subdomain, live }: { projectId: string; subdomain: string | null; live: boolean }) {
  const params = useParams<{ productId: string }>();
  const router = useRouter();
  const [pid, setPid] = useState(params.productId);
  const isNew = pid === "new";
  const [product, setProduct] = useState<Product | null>(null);
  const [store, setStore] = useState<StoreSettings>(null);
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [baseline, setBaseline] = useState<string>(JSON.stringify(blank));
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [extra, setExtra] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const [adding, setAdding] = useState<File[] | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const currency = product?.currency ?? (store?.currency?.trim() || "GHS");
  const cinfo = currencyInfo(currency);
  const set = useCallback(<K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v })), []);

  // Load the product (there is no single-product endpoint, so find it in the list), the store and collections.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [list, st, col] = await Promise.all([
          isNew ? Promise.resolve<Product[]>([]) : api<Product[]>(`/projects/${projectId}/products`),
          api<StoreSettings>(`/projects/${projectId}/store`).catch(() => null),
          loadCollections(projectId),
        ]);
        if (!live) return;
        setStore(st);
        setCollections(col);
        if (isNew) {
          const f = { ...blank };
          setForm(f); setBaseline(JSON.stringify(f)); setState("ready");
          return;
        }
        const p = list.find((x) => x.id === pid);
        if (!p) { setState("missing"); return; }
        const f = formFrom(p);
        setProduct(p);
        setExtra("variants" in p || "images" in p || "costMinor" in p);
        setForm(f); setBaseline(JSON.stringify(f)); setState("ready");
        // Fill in cover photo links that the list didn't carry.
        for (const ph of f.photos) {
          if (ph.url) continue;
          void assetLink(projectId, ph.assetId).then((url) => {
            if (!live || !url) return;
            setForm((cur) => ({ ...cur, photos: cur.photos.map((x) => (x.key === ph.key ? { ...x, url } : x)) }));
          });
        }
      } catch (e) {
        if (!live) return;
        setLoadError(errMsg(e, "We couldn't load this product."));
        setState("error");
      }
    })();
    return () => { live = false; };
    // pid changes after the first save of a new product; that must not reload the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Photo links arrive after load; keep the dirty check about edits, not links.
  const dirtyKey = useMemo(() => JSON.stringify({ ...form, photos: form.photos.map((p) => p.assetId) }), [form]);
  const baseKey = useMemo(() => { try { const b = JSON.parse(baseline) as Form; return JSON.stringify({ ...b, photos: b.photos.map((p) => p.assetId) }); } catch { return baseline; } }, [baseline]);
  const isDirty = dirtyKey !== baseKey;

  // Focus the stock field when coming from "Restock".
  useEffect(() => {
    if (state !== "ready" || new URLSearchParams(window.location.search).get("focus") !== "stock") return;
    const t = setTimeout(() => {
      const el = document.getElementById("stock-anchor");
      const input = document.getElementById("stock-input") ?? document.querySelector<HTMLInputElement>("[data-stock-first]");
      (el ?? input)?.scrollIntoView({ block: "center" });
      input?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [state]);

  const save = useCallback(async () => {
    if (saving || state !== "ready") return;
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Enter a product name";
    let priceMinor = parseMajor(form.price);
    if (form.price.trim() === "" && form.state === "draft") priceMinor = BigInt(PLACEHOLDER_PRICE);
    else if (priceMinor === null || priceMinor <= 0n) errs.price = "Enter a price above zero, like 45 or 45.50";
    let costMinor: bigint | null = null;
    if (form.cost.trim()) {
      costMinor = parseMajor(form.cost);
      if (costMinor === null) errs.cost = "Enter what it costs you, like 20 or 20.50";
    }
    let stock: number | null = null;
    if (!form.variants.length && form.trackStock) {
      if (!/^\d+$/.test(form.stock.trim())) errs.stock = "Enter a whole number, 0 or more";
      else stock = Number(form.stock);
    }
    const variants: { id?: string; optionName: string; name: string; stock: number; priceDeltaMinor: string }[] = [];
    if (form.variants.length) {
      if (!form.optionName.trim()) errs.option = "Name the option, like Size or Colour";
      form.variants.forEach((v) => {
        const d = parseDelta(v.delta);
        if (!v.name.trim()) errs[`v-${v.key}`] = "Give this value a name";
        else if (!/^\d+$/.test(v.stock.trim())) errs[`v-${v.key}`] = "Stock must be a whole number";
        else if (d === null) errs[`v-${v.key}`] = "Price difference must be an amount, like 5 or -2.50";
        else variants.push({ ...(v.id ? { id: v.id } : {}), optionName: form.optionName.trim(), name: v.name.trim(), stock: Number(v.stock), priceDeltaMinor: d.toString() });
      });
    }
    setErrors(errs);
    setFormError("");
    const first = Object.keys(errs)[0];
    if (first) {
      document.getElementById(first === "stock" ? "stock-input" : `f-${first.startsWith("v-") ? "variants" : first}`)?.focus();
      return;
    }

    const body: Record<string, unknown> = {
      name: form.name.trim(), description: form.description.trim(), priceMinor: priceMinor!.toString(), currency, state: form.state, stock: form.variants.length ? null : stock,
    };
    if (form.photos[0]) body.imageAssetId = form.photos[0].assetId;
    if (extra) {
      // CONTRACT: product.extra
      body.costMinor = costMinor === null ? null : costMinor.toString();
      body.variants = variants;
      body.imageAssetIds = form.photos.map((p) => p.assetId);
      if (collections) body.collectionIds = form.collectionIds;
    }
    setSaving(true);
    try {
      const saved = isNew
        ? await api<Product>(`/projects/${projectId}/products`, { method: "POST", body: JSON.stringify(body) })
        : await api<Product>(`/projects/${projectId}/products/${pid}`, { method: "PATCH", body: JSON.stringify(body) });
      const supported = "variants" in saved || "images" in saved || "costMinor" in saved;
      const next: Form = {
        ...form, name: form.name.trim(), description: form.description.trim(),
        variants: supported && saved.variants ? formFrom(saved).variants : form.variants,
        collectionIds: supported && saved.collections ? saved.collections.map((c) => c.id) : form.collectionIds,
      };
      setForm(next); setBaseline(JSON.stringify(next));
      setProduct({ ...(product ?? {}), ...saved } as Product);
      setExtra(isNew ? supported : extra && supported);
      const lost = !supported && (variants.length > 0 || form.photos.length > 1 || costMinor !== null || form.collectionIds.length > 0);
      setNotice(lost ? "Saved. Variants, extra photos, cost and collections aren't available yet, so those weren't saved." : "Saved.");
      if (isNew) {
        setPid(saved.id);
        window.history.replaceState(null, "", `/products/${saved.id}`);
      }
    } catch (e) {
      setFormError(errMsg(e, "We couldn't save this product."));
    } finally {
      setSaving(false);
    }
  }, [saving, state, form, currency, extra, collections, isNew, projectId, pid, product]);

  // Ctrl/Cmd+S saves.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void saveRef.current(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Warn before leaving with unsaved edits: closing the tab, and clicking any in-app link.
  useEffect(() => {
    if (!isDirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== window.location.origin) return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onUnload); document.removeEventListener("click", onClick, true); };
  }, [isDirty]);

  function discard() {
    try {
      const b = JSON.parse(baseline) as Form;
      setForm({ ...b, photos: b.photos.map((p) => ({ ...p, url: form.photos.find((x) => x.assetId === p.assetId)?.url ?? p.url })) });
    } catch { /* ignore */ }
    setErrors({}); setFormError("");
  }

  // Photos
  function movePhoto(from: number, to: number) {
    if (to < 0 || to >= form.photos.length || from === to) return;
    setForm((f) => { const list = [...f.photos]; const [m] = list.splice(from, 1); list.splice(to, 0, m!); return { ...f, photos: list }; });
  }
  async function uploadFiles(files: File[], altText: string, decorative: boolean) {
    setUploading(true); setUploadErr("");
    const added: Photo[] = [];
    try {
      for (const f of files) {
        const up = await uploadPhoto(projectId, f, decorative ? { isDecorative: true } : { altText });
        added.push({ key: newKey(), assetId: up.assetId, url: up.url });
      }
    } catch (e) {
      setUploadErr(errMsg(e, "We couldn't upload that photo."));
    }
    if (added.length) setForm((f) => ({ ...f, photos: [...f.photos, ...added] }));
    setUploading(false);
    if (added.length === files.length) setAdding(null);
  }

  async function remove() {
    try {
      await api(`/projects/${projectId}/products/${pid}`, { method: "DELETE" });
      setBaseline(JSON.stringify(form));
      router.push("/products");
    } catch (e) {
      setFormError(errMsg(e, "We couldn't delete this product."));
      setDeleting(false);
    }
  }

  if (state === "loading") return <section className={`card ${ui.tableCard}`}><SkeletonRows rows={6} /></section>;
  if (state === "missing" || state === "error") {
    return (
      <GateCard icon="/commerce/products-44.svg" title={state === "missing" ? "We couldn't find that product" : "We couldn't load this product"}
        body={state === "missing" ? "It may have been deleted." : loadError}
        action={<Link href="/products" className={ui.linkBtn}>Back to products</Link>} />
    );
  }

  // Derived numbers
  const priceMinor = parseMajor(form.price);
  const costMinor = form.cost.trim() ? parseMajor(form.cost) : null;
  const hasVariants = form.variants.length > 0;
  const totalStock = hasVariants ? form.variants.reduce((n, v) => n + (/^\d+$/.test(v.stock.trim()) ? Number(v.stock) : 0), 0) : null;
  const profit = priceMinor && priceMinor > 0n && costMinor !== null ? priceMinor - costMinor : null;
  const marginPct = profit !== null && priceMinor ? Number((profit * 1000n) / priceMinor) / 10 : null;
  const checkoutOpen = !!store?.checkoutEnabled && !!store.providerAccountRef && !store.checkoutPaused;
  const onSale = form.state === "published";
  const cover = form.photos[0]?.url ?? null;
  const title = form.name.trim() || (isNew ? "New product" : "Untitled product");
  const storeHref = live && subdomain && !isNew && product?.state === "published" ? `/shop/${subdomain}` : null;

  return (
    <>
      <div className={s.top}>
        <Link href="/products" className={s.back}>← Products</Link>
        <div className={s.titleRow}>
          <h1>{title}</h1>
          {isDirty ? <span className={s.unsaved} role="status">Unsaved changes</span> : !isNew && <span className={s.saved} role="status">✓ Saved</span>}
          {storeHref && <a className={s.viewLink} href={storeHref} target="_blank" rel="noreferrer">View on store <span aria-hidden="true">↗</span><span className={ui.srOnly}> (opens in a new tab)</span></a>}
        </div>
      </div>

      {notice && <div role="status" className={ui.successNote}>{notice}</div>}
      {formError && <ErrorNote>{formError}</ErrorNote>}

      <div className={s.layout}>
        <div className={s.main}>
          {/* Photos */}
          <section className="card" aria-labelledby="photos-h">
            <div className={s.cardHead}><h2 id="photos-h">Photos</h2><span className={`${s.hint} spacer`}>The first photo is the cover. Drag to reorder, or use the arrows.</span></div>
            <div className={s.cardBody}>
              <ul className={s.photos}>
                {form.photos.map((ph, i) => (
                  <li key={ph.key} className={s.photo} draggable data-over={dragOver === i && dragFrom !== i}
                    onDragStart={() => setDragFrom(i)} onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(i); }}
                    onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) movePhoto(dragFrom, i); setDragFrom(null); setDragOver(null); }}>
                    {ph.url ? <img src={ph.url} alt="" draggable={false} /> : <div className="skeleton" style={{ width: "100%", height: "100%" }} />}
                    {i === 0 && <span className={s.coverTag}>Cover</span>}
                    <div className={s.photoTools}>
                      <button type="button" className={s.photoBtn} disabled={i === 0} onClick={() => movePhoto(i, i - 1)} aria-label={`Move photo ${i + 1} earlier`}>←</button>
                      <button type="button" className={s.photoBtn} onClick={() => set("photos", form.photos.filter((x) => x.key !== ph.key))} aria-label={`Remove photo ${i + 1}`}>×</button>
                      <button type="button" className={s.photoBtn} disabled={i === form.photos.length - 1} onClick={() => movePhoto(i, i + 1)} aria-label={`Move photo ${i + 1} later`}>→</button>
                    </div>
                  </li>
                ))}
                <li><PhotoPicker onPick={(files) => { setUploadErr(""); setAdding(files); }} /></li>
              </ul>
              {!extra && !isNew && <p className={s.hint}>Only the first photo is saved for now. More photos come with a store update.</p>}
              {adding && (
                <AltForm files={adding} defaultAlt={form.name.trim()} busy={uploading} error={uploadErr}
                  onCancel={() => { setAdding(null); setUploadErr(""); }} onUpload={uploadFiles} />
              )}
            </div>
          </section>

          {/* Details */}
          <section className="card" aria-labelledby="details-h">
            <div className={s.cardHead}><h2 id="details-h">Details</h2></div>
            <div className={s.cardBody}>
              <label className={s.fieldLabel}>
                Name
                <input id="f-name" className={s.input} value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={200} placeholder="Jollof rice with chicken" aria-invalid={!!errors.name} autoFocus={isNew} />
                {errors.name && <span className={s.err}>{errors.name}</span>}
              </label>
              <label className={s.fieldLabel}>
                <span>Description <span className="muted" style={{ fontWeight: 400 }}>Optional</span></span>
                <textarea className={ui.textarea} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={2000} placeholder="What's included, sizes, how it's made" />
              </label>
            </div>
          </section>

          {/* Pricing */}
          <section className="card" aria-labelledby="pricing-h">
            <div className={s.cardHead}><h2 id="pricing-h">Pricing</h2></div>
            <div className={s.cardBody}>
              <div className={s.two}>
                <label className={s.fieldLabel}>
                  Price
                  <span className={s.money}>
                    <span className={s.sym} aria-hidden="true">{cinfo.symbol}</span>
                    <input id="f-price" className={s.input} inputMode="decimal" value={form.price} onChange={(e) => set("price", e.target.value)} placeholder="45.00" aria-invalid={!!errors.price} aria-label={`Price in ${currency}`} />
                  </span>
                  {errors.price ? <span className={s.err}>{errors.price}</span> : <span className={s.hint}>Shoppers pay this plus delivery.</span>}
                </label>
                <label className={s.fieldLabel}>
                  <span>Your cost <span className="muted" style={{ fontWeight: 400 }}>Optional</span></span>
                  <span className={s.money}>
                    <span className={s.sym} aria-hidden="true">{cinfo.symbol}</span>
                    <input id="f-cost" className={s.input} inputMode="decimal" value={form.cost} onChange={(e) => set("cost", e.target.value)} placeholder="20.00" disabled={!extra} aria-invalid={!!errors.cost} aria-label={`Your cost in ${currency}`} />
                  </span>
                  {errors.cost ? <span className={s.err}>{errors.cost}</span> : <span className={s.hint}>{extra ? "Only you see this." : "Cost isn't available yet."}</span>}
                </label>
              </div>
              {marginPct !== null && profit !== null && (
                <div className={s.margin}>
                  <div className={s.marginTrack} role="img" aria-label={`Margin ${marginPct}%`}>
                    <div className={s.marginFill} data-tone={marginPct < 0 ? "neg" : marginPct < 20 ? "low" : "ok"} style={{ width: `${Math.max(0, Math.min(100, marginPct))}%` }} />
                  </div>
                  <span className={s.marginText}>Margin {Math.round(marginPct)}% · {formatMoney(profit.toString(), currency)} each</span>
                </div>
              )}
            </div>
          </section>

          {/* Variants and stock */}
          <section className="card" aria-labelledby="variants-h">
            <div className={s.cardHead}><h2 id="variants-h">Variants and stock</h2></div>
            <div className={s.cardBody} id="f-variants" tabIndex={-1}>
              {!hasVariants && (
                <div id="stock-anchor" className="stack" style={{ gap: 10 }}>
                  <label className={s.check}>
                    <input type="checkbox" checked={form.trackStock} onChange={(e) => set("trackStock", e.target.checked)} />
                    Count how many I have
                  </label>
                  {form.trackStock ? (
                    <div>
                      <Stepper id="stock-input" label="Units in stock" value={form.stock} onChange={(v) => set("stock", v)} />
                      {errors.stock && <div className={s.err}>{errors.stock}</div>}
                    </div>
                  ) : <p className={s.hint}>Shoppers can always order this. Turn counting on to stop sales when it runs out.</p>}
                </div>
              )}

              {extra ? (
                <>
                  {hasVariants && (
                    <>
                      <label className={s.fieldLabel}>
                        Option name
                        <input id="f-option" className={s.input} value={form.optionName} onChange={(e) => set("optionName", e.target.value)} placeholder="Size, Colour, Glaze" maxLength={40} aria-invalid={!!errors.option} />
                        {errors.option && <span className={s.err}>{errors.option}</span>}
                      </label>
                      <div className={s.vhead} aria-hidden="true"><span>Value</span><span>Stock</span><span>Price difference</span><span /></div>
                      {form.variants.map((v, i) => (
                        <div key={v.key}>
                          <div className={s.vrow}>
                            <input className={s.input} aria-label={`Value ${i + 1} name`} value={v.name} placeholder="Small" maxLength={60}
                              onChange={(e) => set("variants", form.variants.map((x) => (x.key === v.key ? { ...x, name: e.target.value } : x)))} />
                            <Stepper label={`${v.name || `Value ${i + 1}`} stock`} value={v.stock} first={i === 0}
                              onChange={(val) => set("variants", form.variants.map((x) => (x.key === v.key ? { ...x, stock: val } : x)))} />
                            <span className={s.money}>
                              <span className={s.sym} aria-hidden="true">{cinfo.symbol}</span>
                              <input className={s.input} inputMode="decimal" aria-label={`${v.name || `Value ${i + 1}`} price difference`} value={v.delta} placeholder="0"
                                onChange={(e) => set("variants", form.variants.map((x) => (x.key === v.key ? { ...x, delta: e.target.value } : x)))} />
                            </span>
                            <button type="button" className={s.linkLike} data-danger="true" aria-label={`Remove ${v.name || `value ${i + 1}`}`}
                              onClick={() => set("variants", form.variants.filter((x) => x.key !== v.key))}>Remove</button>
                          </div>
                          {errors[`v-${v.key}`] && <div className={s.err} style={{ marginTop: 4 }}>{errors[`v-${v.key}`]}</div>}
                        </div>
                      ))}
                      <p className={s.hint}>{totalStock} in stock across all {form.optionName.trim().toLowerCase() || "option"} values. Price difference adds to or takes from the price above.</p>
                    </>
                  )}
                  <div>
                    <Button type="button" variant="secondary" onClick={() => set("variants", [...form.variants, { key: newKey(), name: "", stock: "0", delta: "" }])}>
                      {hasVariants ? "Add another value" : "Add variants, like sizes or colours"}
                    </Button>
                  </div>
                </>
              ) : (
                <div className={s.noteBox}>Variants aren't available yet.</div>
              )}
            </div>
          </section>

          {!isNew && (
            <section className={`card ${s.danger}`} aria-labelledby="danger-h">
              <div className={s.cardHead}><h2 id="danger-h">Delete product</h2></div>
              <div className={s.cardBody}>
                <p className="muted">Shoppers won't see it any more. Orders that already include it keep their name and price.</p>
                <div><Button type="button" variant="secondary" className={s.dangerBtn} onClick={() => setDeleting(true)}>Delete this product</Button></div>
              </div>
            </section>
          )}
        </div>

        <aside className={s.side} aria-label="Status and preview">
          <section className="card" aria-labelledby="status-h">
            <div className={s.cardHead}><h2 id="status-h">Status</h2></div>
            <div className={s.cardBody}>
              <div className={s.seg} role="radiogroup" aria-label="Status">
                <button type="button" role="radio" aria-checked={onSale} data-on="true" onClick={() => set("state", "published")}>On sale</button>
                <button type="button" role="radio" aria-checked={!onSale} onClick={() => set("state", "draft")}>Hidden</button>
              </div>
              <p className={s.hint}>{onSale ? "Shoppers can see this on your store." : "Only you can see this. It stays out of your store."}</p>
            </div>
          </section>

          {extra && collections && (
            <section className="card" aria-labelledby="col-h">
              <div className={s.cardHead}><h2 id="col-h">Collections</h2></div>
              {collections.length === 0 ? <p className="muted">No collections yet. Make one from the Products page.</p> : (
                <div className={s.chips} role="group" aria-label="Collections">
                  {collections.map((c) => {
                    const on = form.collectionIds.includes(c.id);
                    return <button key={c.id} type="button" className={`chip ${s.chipSm}`} aria-pressed={on}
                      onClick={() => set("collectionIds", on ? form.collectionIds.filter((x) => x !== c.id) : [...form.collectionIds, c.id])}>{c.name}</button>;
                  })}
                </div>
              )}
            </section>
          )}

          <section className="card" aria-labelledby="live-h">
            <div className={s.cardHead}><h2 id="live-h">Live on your store</h2></div>
            <div className={s.preview}>
              <div className={s.pvCover}>
                {cover ? <img src={cover} alt="" /> : <span className={s.pvInitial} aria-hidden="true">{(form.name.trim().charAt(0) || "?").toUpperCase()}</span>}
              </div>
              <div className={s.pvBody}>
                <span className={s.pvName}>{form.name.trim() || "Product name"}</span>
                <span className={s.pvPrice}>{priceMinor && priceMinor > 0n ? formatMoney(priceMinor.toString(), currency) : "Price"}</span>
                {hasVariants && (
                  <div className={s.pvChips} aria-label={form.optionName.trim() || "Options"}>
                    {form.variants.filter((v) => v.name.trim()).map((v) => <span key={v.key} className={s.pvChip}>{v.name.trim()}</span>)}
                  </div>
                )}
                <button type="button" className={s.pvBtn} disabled aria-label="Add to basket (preview)">Add to basket</button>
                {onSale && checkoutOpen && <div className={s.pvNote}>Customers can buy this now.</div>}
                {onSale && !checkoutOpen && <div className={s.pvNote} data-tone="muted">Shoppers can see this, but online checkout isn't open yet.</div>}
                {!onSale && <div className={s.pvNote} data-tone="muted">Hidden. Shoppers can't see this.</div>}
              </div>
            </div>
          </section>
        </aside>
      </div>

      {isDirty && (
        <div className={s.bar} role="region" aria-label="Unsaved changes">
          <strong>Unsaved changes</strong>
          <span className="spacer" />
          <button type="button" className={s.barBtn} onClick={discard} disabled={saving}>Discard</button>
          <button type="button" className={s.barBtn} data-primary="true" onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
        </div>
      )}

      {deleting && (
        <Dialog title={`Delete ${product?.name ?? "this product"}?`} width={460} onClose={() => setDeleting(false)}
          footer={<><Button variant="secondary" onClick={() => setDeleting(false)}>Keep it</Button><Button onClick={remove}>Delete product</Button></>}>
          <p className="muted">Shoppers won't see it any more. Orders that already include it keep their name and price.</p>
        </Dialog>
      )}
    </>
  );
}

function Stepper({ id, label, value, onChange, first }: { id?: string; label: string; value: string; onChange: (v: string) => void; first?: boolean }) {
  const n = /^\d+$/.test(value.trim()) ? Number(value) : 0;
  return (
    <span className={s.stepper} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(String(Math.max(0, n - 1)))} disabled={n <= 0} aria-label={`One less. ${label}`}>−</button>
      <input id={id} inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))} aria-label={label} {...(first ? { "data-stock-first": "" } : {})} />
      <button type="button" onClick={() => onChange(String(n + 1))} aria-label={`One more. ${label}`}>+</button>
    </span>
  );
}

function PhotoPicker({ onPick }: { onPick: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={s.addPhoto} style={{ width: "100%" }} onClick={() => ref.current?.click()}>+ Add</button>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden aria-label="Choose photos"
        onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) onPick(f); e.target.value = ""; }} />
    </>
  );
}

/** Before uploading, each photo needs a description for people who can't see it, or to be marked decorative. */
function AltForm({ files, defaultAlt, busy, error, onCancel, onUpload }: {
  files: File[]; defaultAlt: string; busy: boolean; error: string; onCancel: () => void; onUpload: (f: File[], alt: string, decorative: boolean) => void;
}) {
  const [alt, setAlt] = useState(defaultAlt);
  const [decorative, setDecorative] = useState(false);
  const bad = !decorative && !alt.trim();
  return (
    <div className={s.uploadBox}>
      <strong>{files.length === 1 ? files[0]!.name : `${files.length} photos`}</strong>
      <label className={s.fieldLabel}>
        Describe the photo
        <input className={s.input} value={alt} onChange={(e) => setAlt(e.target.value)} disabled={decorative || busy} placeholder="A bowl of jollof rice with grilled chicken" maxLength={200} autoFocus />
        <span className={s.hint}>For people who can't see it, like screen reader users.</span>
      </label>
      <label className={s.check}><input type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} disabled={busy} /> This photo is just decoration</label>
      {error && <span className={s.err} role="alert">{error}</span>}
      <div className="row" style={{ gap: 8 }}>
        <Button type="button" onClick={() => onUpload(files, alt.trim(), decorative)} disabled={busy || bad}>{busy ? "Uploading…" : "Upload"}</Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
      </div>
    </div>
  );
}
