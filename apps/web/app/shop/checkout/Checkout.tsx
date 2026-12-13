"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import btn from "@/components/Button.module.css";
import { Field } from "@/components/Field";
import { ApiError } from "@/lib/api";
import { formatMinor } from "@/lib/format";
import { Frame } from "../_lib/Frame";
import { IconBack, IconLock } from "../_lib/icons";
import {
  NETWORKS, basketItems, checkoutIdFor, createOrder, getStore, quote, readBasket, rememberPayment, startPayment, whatsappHref,
  type NetworkId, type Store, type Totals,
} from "../_lib/shop";
import s from "../_lib/shop.module.css";
import { track } from "../_lib/track";

type Quote = Awaited<ReturnType<typeof quote>>;
const SHOPPER_KEY = "krepton.shopper";

/**
 * Figma screen 10. Shows the API's own breakdown (subtotal, delivery, VAT and levies as the shop
 * set them), then creates the order and starts the mobile money prompt.
 */
export function Checkout({ site }: { site: string }) {
  const router = useRouter();
  const [store, setStore] = useState<Store>();
  const [q, setQ] = useState<Quote>();
  const [state, setState] = useState<"loading" | "ready" | "empty" | "blocked" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [network, setNetwork] = useState<NetworkId>("mtn");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string; form?: string }>({});
  const [paying, setPaying] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { track("checkout_start", site); }, [site]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SHOPPER_KEY) ?? "{}");
      if (saved.name) setName(saved.name);
      if (saved.phone) setPhone(saved.phone);
      if (NETWORKS.some((n) => n.id === saved.network)) setNetwork(saved.network);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!site) { setState("error"); setLoadError("This checkout link is missing the shop. Go back to the shop and open your basket again."); return; }
    let live = true;
    setState("loading");
    (async () => {
      try {
        const st = await getStore(site);
        if (!live) return;
        setStore(st);
        const items = basketItems(readBasket(site));
        if (items.length === 0) { setState("empty"); return; }
        if (!st.checkout.open) { setState("blocked"); setLoadError(st.checkout.message ?? "Online ordering is unavailable."); return; }
        const res = await quote(site, items);
        if (!live) return;
        setQ(res);
        setState("ready");
      } catch (e) {
        if (!live) return;
        setLoadError(e instanceof Error ? e.message : "Something went wrong. Try again.");
        setState(e instanceof ApiError && e.status === 422 ? "blocked" : "error");
      }
    })();
    return () => { live = false; };
  }, [site, attempt]);

  async function pay(e: FormEvent) {
    e.preventDefault();
    if (!q || paying) return;
    const digits = phone.replace(/\D/g, "");
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter your name so the shop knows who ordered";
    if (digits.length < 10 || digits.length > 12) next.phone = "Enter the 10-digit mobile money number, e.g. 024 123 4567";
    setErrors(next);
    if (next.name || next.phone) {
      document.querySelector<HTMLInputElement>(`input[name="${next.name ? "shopperName" : "momoNumber"}"]`)?.focus();
      return;
    }

    setPaying(true);
    try { localStorage.setItem(SHOPPER_KEY, JSON.stringify({ name: name.trim(), phone: digits, network })); } catch { /* ignore */ }
    const items = basketItems(readBasket(site));
    try {
      const order = await createOrder(site, { checkoutId: checkoutIdFor(site, items), items, shopper: { name: name.trim(), phone: digits } });
      rememberPayment(order.id, { phone: digits, network });
      if (order.paymentState !== "paid") {
        try {
          await startPayment(order.id, { phone: digits, network });
        } catch (err) {
          // Already paid (e.g. an earlier tab finished): the status page shows the receipt.
          if (!(err instanceof ApiError && err.status === 409)) throw err;
        }
      }
      router.push(`/shop/order/${order.id}?site=${encodeURIComponent(site)}`);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "We couldn’t start the payment. Try again." });
      setPaying(false);
    }
  }

  const menuHref = site ? `/shop/${encodeURIComponent(site)}` : null;
  const header = (
    <header className={s.header}>
      {menuHref
        ? <Link className={s.iconBtn} href={menuHref} aria-label="Back to the menu"><IconBack /></Link>
        : <span style={{ width: 32 }} />}
      <div className={s.headerTitle}>
        <strong>Checkout</strong>
        {store && <span>{store.businessName}</span>}
      </div>
    </header>
  );

  if (state === "loading") {
    return (
      <Frame>
        {header}
        <div className={s.body} aria-busy="true">
          <span className={s.srOnly} role="status">Loading your order…</span>
          <div className="skeleton" style={{ height: 180, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 184, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 64, borderRadius: 12 }} />
        </div>
      </Frame>
    );
  }

  if (state !== "ready" || !q) {
    const title = state === "empty" ? "Your basket is empty" : state === "blocked" ? "Can’t check out right now" : "We couldn’t load your order";
    const text = state === "empty" ? "Add something from the menu, then come back to pay." : loadError;
    return (
      <Frame>
        {header}
        <div className={s.centerState} role={state === "empty" ? undefined : "alert"}>
          <h1 style={{ fontSize: 22, lineHeight: "28px" }}>{title}</h1>
          <p>{text}</p>
          {state === "blocked" && store?.whatsapp && (
            <a className={`${btn.btn} ${btn.secondary}`} href={whatsappHref(store.whatsapp)} target="_blank" rel="noopener noreferrer">Order on WhatsApp</a>
          )}
          {state === "error" && site && <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
          {menuHref && <Link className={`${btn.btn} ${state === "empty" ? btn.primary : btn.plain}`} href={menuHref}>Back to the menu</Link>}
        </div>
      </Frame>
    );
  }

  const t: Totals = q.totals;
  // CONTRACT: product.extra. Name the chosen variant on each line, from the quote or from the shop's own list.
  const variantLabel = (i: Quote["items"][number]) => {
    if (i.variantName) return i.variantName;
    const vid = i.variantId ?? basketItems(readBasket(site)).find((b) => b.productId === i.productId && b.variantId)?.variantId;
    return store?.products.find((p) => p.id === i.productId)?.variants?.find((v) => v.id === vid)?.name ?? null;
  };
  const total = formatMinor(t.total.amountMinor, t.currency);
  return (
    <Frame>
      {header}
      <form onSubmit={pay} noValidate style={{ display: "contents" }}>
        <div className={s.body}>
          <section aria-labelledby="summary-title" style={{ display: "grid", gap: 12 }}>
            <div className={s.sectionHead}>
              <h2 id="summary-title">Order summary</h2>
              {menuHref && <Link className={s.editLink} href={menuHref}>Edit</Link>}
            </div>
            <div className={s.summary}>
              {q.items.map((i) => (
                <div key={`${i.productId}|${i.variantId ?? ""}`} className={s.line}>
                  <span className={s.grow}><span className={s.qty}>{i.quantity}×</span>{i.name}{variantLabel(i) && <span className={s.lineMuted}> · {variantLabel(i)}</span>}</span>
                  <span>{formatMinor(BigInt(i.unitPriceMinor) * BigInt(i.quantity), t.currency)}</span>
                </div>
              ))}
              <div className={s.line}><span className={`${s.grow} ${s.lineMuted}`}>Subtotal</span><span>{formatMinor(t.subtotal.amountMinor, t.currency)}</span></div>
              <div className={s.line}><span className={`${s.grow} ${s.lineMuted}`}>Delivery</span><span>{BigInt(t.delivery.amountMinor) > 0n ? formatMinor(t.delivery.amountMinor, t.currency) : "Free"}</span></div>
              {t.taxes.map((x) => (
                <div key={x.label} className={s.line}><span className={`${s.grow} ${s.lineMuted}`}>{x.label}</span><span>{formatMinor(x.amount.amountMinor, t.currency)}</span></div>
              ))}
              <div className={s.totalLine}><span>Total to pay</span><span>{total}</span></div>
            </div>
          </section>

          <section aria-labelledby="pay-title" style={{ display: "grid", gap: 16 }}>
            <h2 id="pay-title" style={{ fontSize: 18, lineHeight: "24px" }}>Pay with mobile money</h2>
            <fieldset className={s.networks}>
              <legend>Network</legend>
              {NETWORKS.map((n) => (
                <label key={n.id} className={s.network}>
                  <input type="radio" name="network" value={n.id} checked={network === n.id} onChange={() => setNetwork(n.id)} />
                  <span className={s.networkMark} style={{ background: n.color, color: n.ink }} aria-hidden>{n.mark}</span>
                  <span className={s.networkName}>{n.label}</span>
                  <span className={s.radioDot} aria-hidden />
                </label>
              ))}
            </fieldset>
            <div className={s.fields}>
              <Field name="shopperName" label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
              <Field name="momoNumber" label="Mobile money number" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="024 123 4567"
                value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} helper="You’ll get a prompt on this phone to approve the payment" />
            </div>
          </section>

          {errors.form && <div className={s.notice} data-tone="critical" role="alert">{errors.form}</div>}
        </div>

        <div className={s.bottom}>
          <Button type="submit" size="lg" disabled={paying} aria-busy={paying}>
            {paying ? <><span className={s.spinner} aria-hidden /> Sending prompt…</> : `Pay ${total}`}
          </Button>
          <p className={s.secure}><IconLock size={14} /> Secure payment. You approve it on your phone with your PIN.</p>
        </div>
      </form>
    </Frame>
  );
}
