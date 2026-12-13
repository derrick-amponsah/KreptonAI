"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import btn from "@/components/Button.module.css";
import { ApiError } from "@/lib/api";
import { formatMinor } from "@/lib/format";
import { Frame } from "../../_lib/Frame";
import { IconAlert, IconCheck, IconPhone } from "../../_lib/icons";
import { NETWORKS, finishCheckout, getOrder, getStore, maskPhone, recallPayment, startPayment, type OrderSummary } from "../../_lib/shop";
import s from "../../_lib/shop.module.css";

const POLL_MS = 3000;

/**
 * Pending -> confirmed (or unsuccessful) by polling the public order status. The provider's
 * webhook updates the order; this page only reads it, so closing it is safe.
 */
export function OrderStatus({ orderId, siteHint }: { orderId: string; siteHint: string | null }) {
  const [order, setOrder] = useState<OrderSummary>();
  const [loadError, setLoadError] = useState<{ status: number; message: string }>();
  const [businessName, setBusinessName] = useState<string>();
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");
  const [pollKey, setPollKey] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const paid = useRef(false);

  const site = order?.site ?? siteHint;
  const payment = recallPaymentSafe(orderId);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const o = await getOrder(orderId);
        if (stop) return;
        setOrder(o);
        setLoadError(undefined);
        if (effectiveState(o) !== "pending") return;
      } catch (e) {
        if (stop) return;
        const status = e instanceof ApiError ? e.status : 0;
        setLoadError({ status, message: e instanceof Error ? e.message : "Something went wrong." });
        if (status === 404) return;
      }
      // Slow down when the tab is hidden; the webhook does the real work.
      timer = setTimeout(poll, document.hidden ? POLL_MS * 4 : POLL_MS);
    }
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [orderId, pollKey]);

  useEffect(() => {
    if (!site) return;
    getStore(site).then((st) => setBusinessName(st.businessName)).catch(() => {});
  }, [site]);

  // On confirmation: empty the basket once, and move focus to the new heading.
  useEffect(() => {
    if (!order) return;
    if (order.paymentState === "paid" && !paid.current) {
      paid.current = true;
      if (order.site) finishCheckout(order.site);
    }
    if (effectiveState(order) !== "pending") headingRef.current?.focus();
  }, [order]);

  const retry = useCallback(async () => {
    if (!payment) return;
    setRetrying(true);
    setRetryError("");
    try {
      await startPayment(orderId, payment);
      setOrder((o) => (o ? { ...o, paymentState: "pending", lastAttempt: { state: "pending", expiresAt: new Date(Date.now() + 600_000).toISOString() } } : o));
      setPollKey((k) => k + 1);
    } catch (e) {
      setRetryError(e instanceof Error ? e.message : "We couldn’t send a new prompt. Try again.");
      if (e instanceof ApiError && e.status === 409) setPollKey((k) => k + 1);
    } finally {
      setRetrying(false);
    }
  }, [orderId, payment]);

  const menuHref = site ? `/shop/${encodeURIComponent(site)}` : null;
  const backToMenu = menuHref
    ? <Link className={`${btn.btn} ${btn.primary} ${btn.lg}`} href={menuHref}>Back to the menu</Link>
    : null;

  if (!order) {
    if (loadError) {
      const notFound = loadError.status === 404;
      return (
        <Frame>
          <div className={s.centerState} role="alert">
            <h1 style={{ fontSize: 22, lineHeight: "28px" }}>{notFound ? "We can’t find that order" : "We couldn’t check your order"}</h1>
            <p>{notFound ? "Check the link you were sent. If you paid, the shop will still receive your order." : `${loadError.message} We’ll keep trying.`}</p>
          </div>
          {backToMenu && <div className={s.bottom}>{backToMenu}</div>}
        </Frame>
      );
    }
    return (
      <Frame>
        <div className={s.centerState} role="status"><span className={s.spinner} aria-hidden /> <p>Checking your payment…</p></div>
      </Frame>
    );
  }

  const state = effectiveState(order);
  const t = order.totals;
  const total = formatMinor(t.total.amountMinor, t.currency);
  const networkLabel = payment ? NETWORKS.find((n) => n.id === payment.network)?.label : undefined;
  const expired = order.lastAttempt?.state === "expired";
  const neverSent = !order.lastAttempt;

  const receipt = (
    <div className={s.receipt}>
      <div className={s.receiptHead}><span className="muted">Order</span><strong>{order.reference}</strong></div>
      {order.items.map((i, n) => (
        <div key={n} className={s.line}>
          <span className={s.grow}><span className={s.qty}>{i.quantity}×</span>{i.name}</span>
          <span>{formatMinor(BigInt(i.unitPriceMinor) * BigInt(i.quantity), t.currency)}</span>
        </div>
      ))}
      <div className={s.totalLine}><span>{state === "paid" ? "Total paid" : "Total"}</span><span>{total}</span></div>
    </div>
  );

  return (
    <Frame>
      <header className={s.header}>
        <div className={s.logo} aria-hidden>{(businessName ?? "K").trim().charAt(0).toUpperCase()}</div>
        <div className={s.headerTitle}><strong>{businessName ?? "Your order"}</strong><span>Order {order.reference}</span></div>
      </header>

      <div className={s.status} aria-live="polite" aria-atomic="true">
        {state === "pending" && (
          <>
            <div className={s.statusIcon} data-tone="pending"><IconPhone /></div>
            <Badge tone="warning">Waiting for approval</Badge>
            <h1>Approve the payment on your phone</h1>
            <p className={s.statusText}>
              We sent a {networkLabel ?? "mobile money"} prompt{payment ? ` to ${maskPhone(payment.phone)}` : ""}. Enter your PIN to pay <strong style={{ color: "var(--text)" }}>{total}</strong>.
            </p>
            <ol className={s.steps}>
              <li>Unlock your phone and open the prompt</li>
              <li>Check the amount is {total}</li>
              <li>Enter your mobile money PIN to approve</li>
            </ol>
            <p className={s.statusText} style={{ fontSize: 12, display: "flex", gap: 8, alignItems: "center" }}>
              <span className={s.spinner} aria-hidden /> This page updates on its own. No prompt? Dial your network’s MoMo menu to approve pending payments.
            </p>
          </>
        )}

        {state === "paid" && (
          <>
            <div className={s.statusIcon} data-tone="success"><IconCheck size={32} /></div>
            <Badge tone="success">Paid</Badge>
            <h1 ref={headingRef} tabIndex={-1}>Payment confirmed</h1>
            <p className={s.statusText}>Thank you{businessName ? `. ${businessName} has your order` : ". The shop has your order"} and will be in touch about delivery.</p>
            {receipt}
          </>
        )}

        {state === "failed" && (
          <>
            <div className={s.statusIcon} data-tone="critical"><IconAlert /></div>
            <Badge tone="critical">{expired ? "Timed out" : "Unsuccessful"}</Badge>
            <h1 ref={headingRef} tabIndex={-1}>{expired ? "The payment request timed out" : "Payment didn’t go through"}</h1>
            <p className={s.statusText}>
              No money was taken. {neverSent ? "The payment prompt wasn’t sent." : expired ? "The prompt wasn’t approved in time." : "The payment was declined or cancelled."}{" "}
              {payment ? `Send a new prompt to ${maskPhone(payment.phone)}, or use a different number.` : "Start again from your basket to pay."}
            </p>
            {retryError && <div className={s.notice} data-tone="critical" role="alert" style={{ width: "100%" }}>{retryError}</div>}
            {receipt}
          </>
        )}
      </div>

      {state === "paid" && backToMenu && <div className={s.bottom}>{backToMenu}</div>}

      {state === "failed" && (
        <div className={s.bottom}>
          {payment
            ? <Button size="lg" onClick={retry} disabled={retrying} aria-busy={retrying}>{retrying ? "Sending prompt…" : `Try again · ${total}`}</Button>
            : site && <Link className={`${btn.btn} ${btn.primary} ${btn.lg}`} href={`/shop/checkout?site=${encodeURIComponent(site)}`}>Back to checkout</Link>}
          {site && payment && <Link className={`${btn.btn} ${btn.secondary} ${btn.lg}`} href={`/shop/checkout?site=${encodeURIComponent(site)}`}>Use a different number</Link>}
          {menuHref && <Link className={`${btn.btn} ${btn.plain}`} href={menuHref} style={{ justifySelf: "center" }}>Back to the menu</Link>}
        </div>
      )}
    </Frame>
  );
}

/**
 * The order stays "pending" if the provider refused the charge outright or the prompt was never
 * sent; the latest attempt tells us, so the shopper isn't left waiting on nothing.
 */
function effectiveState(o: OrderSummary): OrderSummary["paymentState"] {
  if (o.paymentState !== "pending") return o.paymentState;
  const a = o.lastAttempt?.state;
  return !a || a === "failed" || a === "expired" ? "failed" : "pending";
}

function recallPaymentSafe(orderId: string) {
  return typeof window === "undefined" ? null : recallPayment(orderId);
}
