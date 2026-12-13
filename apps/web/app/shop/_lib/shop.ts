// Shared helpers for the public shopper screens (Figma 9-12). No sign-in: the site is
// identified by its hosted subdomain, sent to the API as x-site-host like the edge does.
import { api } from "@/lib/api";

/** CONTRACT: product.extra. Absent until the store response carries variants. */
export interface StoreVariant {
  id: string;
  optionName: string;
  name: string;
  stock?: number | null;
  priceDeltaMinor?: string | number | null;
}

export interface StoreProduct {
  id: string;
  name: string;
  description: string | null;
  priceMinor: string;
  currency: string;
  available: boolean;
  stock: number | null;
  image: { url: string; alt: string } | null;
  variants?: StoreVariant[];
}

export interface Store {
  subdomain: string;
  businessName: string;
  tagline: string | null;
  audience: string | null;
  hours: string | null;
  whatsapp: string | null;
  currency: string;
  deliveryChargeMinor: string;
  checkout: { open: boolean; message?: string };
  products: StoreProduct[];
}

export interface Totals {
  currency: string;
  subtotal: { amountMinor: string };
  delivery: { amountMinor: string };
  taxes: { label: string; amount: { amountMinor: string } }[];
  total: { amountMinor: string };
}

export interface OrderSummary {
  id: string;
  reference: string;
  paymentState: "pending" | "paid" | "failed";
  totals: Totals;
  lastAttempt: { state: "initiated" | "pending" | "succeeded" | "failed" | "expired" | "duplicate"; expiresAt: string } | null;
  site: string | null;
  items: { name: string; quantity: number; unitPriceMinor: string }[];
}

export const NETWORKS = [
  { id: "mtn", label: "MTN MoMo", mark: "MTN", color: "#FFCC00", ink: "#172033" },
  { id: "telecel", label: "Telecel Cash", mark: "T", color: "#E30613", ink: "#FFFFFF" },
  { id: "airteltigo", label: "AT Money", mark: "AT", color: "#0B3D91", ink: "#FFFFFF" },
] as const;
export type NetworkId = (typeof NETWORKS)[number]["id"];

const siteHeaders = (site: string) => ({ "x-site-host": site });

export const getStore = (site: string) => api<Store>(`/public/sites/${encodeURIComponent(site)}/store`);

export type BasketItems = { productId: string; quantity: number; variantId?: string }[];

export const quote = (site: string, items: BasketItems) =>
  api<{ totals: Totals; items: { productId: string; variantId?: string; variantName?: string; name: string; quantity: number; unitPriceMinor: string }[] }>("/public/checkout/quote", {
    method: "POST", headers: siteHeaders(site), body: JSON.stringify({ items }),
  });

export const createOrder = (site: string, body: { checkoutId: string; items: BasketItems; shopper: { name: string; phone: string } }) =>
  api<OrderSummary>("/public/checkout", { method: "POST", headers: siteHeaders(site), body: JSON.stringify(body) });

export const startPayment = (orderId: string, body: { phone: string; network: NetworkId }) =>
  api<{ attemptId: string; status: "pending" | "failed"; message: string }>(`/public/checkout/${orderId}/pay`, { method: "POST", body: JSON.stringify(body) });

export const getOrder = (orderId: string) => api<OrderSummary>(`/public/checkout/${orderId}`);

/* ---------- Basket: localStorage, one per site ---------- */

export type Basket = Record<string, number>; // line key -> quantity. The key is the productId, or productId|variantId for a variant.
export const lineKey = (productId: string, variantId?: string | null) => (variantId ? `${productId}|${variantId}` : productId);
export function splitKey(key: string): { productId: string; variantId?: string } {
  const [productId, variantId] = key.split("|");
  return variantId ? { productId: productId!, variantId } : { productId: productId! };
}
export const hasVariants = (p: StoreProduct) => !!p.variants && p.variants.length > 0;
export const variantPrice = (p: StoreProduct, v?: StoreVariant | null) => (BigInt(p.priceMinor) + BigInt(v?.priceDeltaMinor ?? 0)).toString();
/** Units a shopper can still add for this product or variant (99 at most). */
export const maxFor = (p: StoreProduct, v?: StoreVariant | null) => Math.min(99, typeof v?.stock === "number" ? v.stock : p.stock ?? 99);
const basketKey = (site: string) => `krepton.basket.${site}`;

export function readBasket(site: string): Basket {
  try {
    const raw = JSON.parse(localStorage.getItem(basketKey(site)) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function writeBasket(site: string, b: Basket) {
  try {
    const clean = Object.fromEntries(Object.entries(b).filter(([, q]) => q > 0));
    if (Object.keys(clean).length) localStorage.setItem(basketKey(site), JSON.stringify(clean));
    else localStorage.removeItem(basketKey(site));
  } catch {
    /* private mode: basket lives for this page only */
  }
}

export const basketItems = (b: Basket): BasketItems =>
  Object.entries(b).filter(([, q]) => q > 0).sort(([a], [c]) => a.localeCompare(c)).map(([key, quantity]) => ({ ...splitKey(key), quantity }));

/**
 * One checkoutId per site + basket contents: refreshes and double taps return the same order
 * (SHP-07), while a changed basket gets a new order.
 */
export function checkoutIdFor(site: string, items: BasketItems) {
  const key = `krepton.checkout.${site}.${items.map((i) => `${i.productId}${i.variantId ? `|${i.variantId}` : ""}x${i.quantity}`).join(",")}`;
  try {
    const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** After a confirmed payment: empty the basket and forget its checkoutIds. */
export function finishCheckout(site: string) {
  writeBasket(site, {});
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(`krepton.checkout.${site}.`)) sessionStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}

/* Remembers the number and network used for an order so "Try again" can re-send the prompt. */
const payKey = (orderId: string) => `krepton.pay.${orderId}`;
export function rememberPayment(orderId: string, p: { phone: string; network: NetworkId }) {
  try { sessionStorage.setItem(payKey(orderId), JSON.stringify(p)); } catch { /* ignore */ }
}
export function recallPayment(orderId: string): { phone: string; network: NetworkId } | null {
  try { return JSON.parse(sessionStorage.getItem(payKey(orderId)) ?? "null"); } catch { return null; }
}

export function maskPhone(phone: string) {
  const d = phone.replace(/\D/g, "");
  return d.length >= 7 ? `${d.slice(0, 3)} ••• ${d.slice(-4)}` : phone;
}

export const whatsappHref = (n: string) => `https://wa.me/${n.replace(/\D/g, "")}`;
