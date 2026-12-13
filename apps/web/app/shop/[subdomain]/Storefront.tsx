"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { ApiError } from "@/lib/api";
import { formatMinor } from "@/lib/format";
import { Frame } from "../_lib/Frame";
import { IconBag, IconChat, IconMinus, IconPlus } from "../_lib/icons";
import { getStore, hasVariants, lineKey, maxFor, readBasket, splitKey, variantPrice, whatsappHref, writeBasket, type Basket, type Store, type StoreProduct, type StoreVariant } from "../_lib/shop";
import s from "../_lib/shop.module.css";
import { track } from "../_lib/track";

export function Storefront({ site }: { site: string }) {
  const [store, setStore] = useState<Store>();
  const [error, setError] = useState<{ status: number; message: string }>();
  const [basket, setBasket] = useState<Basket>({});
  const [announce, setAnnounce] = useState("");
  const [attempt, setAttempt] = useState(0);
  // Chosen variant per product, and a prompt for products where the shopper tried to add without choosing.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [needs, setNeeds] = useState<string>();

  useEffect(() => { track("page_view", site); }, [site]);

  useEffect(() => {
    setBasket(readBasket(site));
    // Keep tabs in step: adding in one tab updates the basket bar in another.
    const onStorage = (e: StorageEvent) => { if (e.key === `krepton.basket.${site}`) setBasket(readBasket(site)); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [site]);

  useEffect(() => {
    let live = true;
    setError(undefined);
    getStore(site)
      .then((st) => {
        if (!live) return;
        setStore(st);
        document.title = `${st.businessName} · Order online`;
        // Drop basket lines for products that are gone or sold out.
        const b = readBasket(site);
        const kept = Object.fromEntries(Object.entries(b).filter(([key]) => {
          const { productId, variantId } = splitKey(key);
          const p = st.products.find((x) => x.id === productId);
          if (!p || !p.available) return false;
          if (hasVariants(p)) return !!variantId && !!p.variants!.find((v) => v.id === variantId && v.stock !== 0);
          return !variantId;
        }));
        if (Object.keys(kept).length !== Object.keys(b).length) { writeBasket(site, kept); setBasket(kept); }
      })
      .catch((e) => live && setError({ status: e instanceof ApiError ? e.status : 0, message: e instanceof Error ? e.message : "Something went wrong." }));
    return () => { live = false; };
  }, [site, attempt]);

  const lines = useMemo(() => {
    if (!store) return [];
    return Object.entries(basket).filter(([, q]) => q > 0).flatMap(([key, q]) => {
      const { productId, variantId } = splitKey(key);
      const p = store.products.find((x) => x.id === productId);
      return p ? [{ p, v: p.variants?.find((x) => x.id === variantId), q }] : [];
    });
  }, [store, basket]);
  const count = lines.reduce((n, l) => n + l.q, 0);
  const subtotal = lines.reduce((sum, l) => sum + BigInt(variantPrice(l.p, l.v)) * BigInt(l.q), 0n);

  function setQty(p: StoreProduct, q: number, v?: StoreVariant) {
    const max = maxFor(p, v);
    const key = lineKey(p.id, v?.id);
    const label = v ? `${p.name} (${v.name})` : p.name;
    if (q > (basket[key] ?? 0)) track("add_to_cart", site, { productId: p.id });
    const next = { ...basket, [key]: Math.max(0, Math.min(max, q)) };
    if (next[key] === 0) delete next[key];
    setBasket(next);
    writeBasket(site, next);
    setAnnounce(next[key] ? `${label}: ${next[key]} in your basket` : `${label} removed from your basket`);
  }

  if (error) {
    const notFound = error.status === 404;
    return (
      <Frame>
        <div className={s.centerState} role="alert">
          <h1 style={{ fontSize: 22, lineHeight: "28px" }}>{notFound ? "This shop isn’t available" : "We couldn’t load this shop"}</h1>
          <p>{notFound ? "Check the address. The shop may have moved or isn’t online right now." : error.message}</p>
          {!notFound && <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
        </div>
      </Frame>
    );
  }

  if (!store) {
    return (
      <Frame>
        <header className={s.header}><div className={`${s.logo} skeleton`} /><div className={s.headerTitle}><div className="skeleton" style={{ height: 16, width: 140 }} /></div></header>
        <div className={s.body} aria-busy="true">
          <span className={s.srOnly} role="status">Loading the shop…</span>
          <div className="skeleton" style={{ height: 132, borderRadius: 12 }} />
          {[0, 1, 2].map((i) => <div key={i} className={`skeleton ${s.skelRow}`} style={{ borderRadius: 12 }} />)}
        </div>
      </Frame>
    );
  }

  const open = store.checkout.open;
  return (
    <Frame>
      <header className={s.header}>
        <div className={s.logo} aria-hidden>{store.businessName.trim().charAt(0).toUpperCase()}</div>
        <div className={s.headerTitle}>
          <strong>{store.businessName}</strong>
          {store.hours && <span>{store.hours}</span>}
        </div>
        {store.whatsapp && (
          <a className={s.chatLink} href={whatsappHref(store.whatsapp)} target="_blank" rel="noopener noreferrer">
            <IconChat /> Chat<span className={s.srOnly}> on WhatsApp (opens in a new tab)</span>
          </a>
        )}
      </header>

      <div className={s.body}>
        <section className={s.hero} aria-labelledby="hero-title">
          <span className="eyebrow" style={{ color: "rgba(255,255,255,.7)" }}>{open ? "Order online" : "Our menu"}</span>
          <h1 id="hero-title">{store.tagline ?? `Order from ${store.businessName}`}</h1>
          {store.audience && <p>{store.audience}</p>}
          <div className={s.heroMeta}>
            {open && <span>Pay with mobile money</span>}
            <span>{BigInt(store.deliveryChargeMinor) > 0n ? `Delivery ${formatMinor(store.deliveryChargeMinor, store.currency)}` : "Free delivery"}</span>
          </div>
        </section>

        {!open && (
          <div className={s.notice} data-tone="warning" role="status">
            <span>
              {store.checkout.message ?? "Online ordering is unavailable."}{" "}
              {store.whatsapp ? <a href={whatsappHref(store.whatsapp)} target="_blank" rel="noopener noreferrer">Order on WhatsApp</a> : "Contact the shop to order."}
            </span>
          </div>
        )}

        <section aria-labelledby="menu-title" style={{ display: "grid", gap: 12 }}>
          <div className={s.sectionHead}>
            <h2 id="menu-title">Menu</h2>
            {store.products.length > 0 && <span className="muted">{store.products.length} {store.products.length === 1 ? "item" : "items"}</span>}
          </div>

          {store.products.length === 0 ? (
            <div className={s.centerState} style={{ padding: "32px 16px", border: "1px dashed var(--border-strong)", borderRadius: 12 }}>
              <strong>Nothing on the menu yet</strong>
              <p>The shop hasn’t added products. {store.whatsapp ? <a href={whatsappHref(store.whatsapp)} target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a> : "Check back soon."}</p>
            </div>
          ) : (
            <ul className={s.list}>
              {store.products.map((p) => {
                const withVariants = hasVariants(p);
                const v = withVariants ? p.variants!.find((x) => x.id === picked[p.id]) : undefined;
                const q = basket[lineKey(p.id, v?.id)] ?? 0;
                const max = maxFor(p, v);
                const allGone = withVariants && p.variants!.every((x) => x.stock === 0);
                const sold = !p.available || allGone;
                const inBasket = withVariants ? Object.entries(basket).filter(([k]) => splitKey(k).productId === p.id) : [];
                const optionName = withVariants ? (p.variants![0]!.optionName || "option") : "";
                return (
                  <li key={p.id} className={s.product} data-added={q > 0 || inBasket.length > 0}>
                    {p.image
                      ? <img className={s.thumb} src={p.image.url} alt={p.image.alt} width={72} height={72} loading="lazy" />
                      : <div className={s.thumb} aria-hidden>{p.name.trim().charAt(0).toUpperCase()}</div>}
                    <div className={s.productInfo}>
                      <span className={s.productName}>{p.name}</span>
                      {p.description && <span className={s.productDesc}>{p.description}</span>}
                      {withVariants && !sold && (
                        <div role="radiogroup" aria-label={`${p.name}: choose a ${optionName.toLowerCase()}`} className={s.variants}>
                          {p.variants!.map((x) => (
                            <button key={x.id} type="button" role="radio" aria-checked={picked[p.id] === x.id} className={s.variantChip} disabled={x.stock === 0}
                              onClick={() => { setPicked((m) => ({ ...m, [p.id]: x.id })); setNeeds(undefined); }}>
                              {x.name}{x.stock === 0 ? " (sold out)" : ""}
                            </button>
                          ))}
                        </div>
                      )}
                      {needs === p.id && !v && <span className={s.needChoice} role="alert">Choose a {optionName.toLowerCase()} first</span>}
                      {inBasket.length > 0 && (
                        <span className={s.productDesc}>In your basket: {inBasket.map(([k, n]) => `${p.variants!.find((x) => x.id === splitKey(k).variantId)?.name ?? ""} ×${n}`).join(", ")}</span>
                      )}
                      <div className={s.productFoot}>
                        <span className={s.price}>{formatMinor(variantPrice(p, v), p.currency)}</span>
                        {sold ? (
                          <Badge tone="neutral">Sold out</Badge>
                        ) : !open ? null : q === 0 ? (
                          <button type="button" className={s.addBtn} aria-label={`Add ${p.name}`}
                            onClick={() => { if (withVariants && !v) { setNeeds(p.id); return; } setNeeds(undefined); setQty(p, 1, v); }}>Add</button>
                        ) : (
                          <div className={s.stepper} role="group" aria-label={`${p.name} quantity`}>
                            <button type="button" onClick={() => setQty(p, q - 1, v)} aria-label={q === 1 ? `Remove ${p.name}` : `One less ${p.name}`}><IconMinus /></button>
                            <span>{q} added</span>
                            <button type="button" onClick={() => setQty(p, q + 1, v)} disabled={q >= max} aria-label={q >= max ? `No more ${p.name} available` : `One more ${p.name}`}><IconPlus /></button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <p className={s.srOnly} aria-live="polite">{announce}</p>

      {open && count > 0 && (
        <div className={s.bottom}>
          <Link className={s.basketBar} href={`/shop/checkout?site=${encodeURIComponent(site)}`}>
            <IconBag />
            <span className={s.grow}>View basket · {formatMinor(subtotal.toString(), store.currency)}</span>
            <span className={s.basketCount} aria-label={`${count} ${count === 1 ? "item" : "items"}`}>{count}</span>
          </Link>
        </div>
      )}
    </Frame>
  );
}
