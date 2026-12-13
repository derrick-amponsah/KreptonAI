// Anonymous visit beacons for the shop. Never throws; stores only a random key (no personal data).
export type TrackKind = "page_view" | "product_view" | "add_to_cart" | "checkout_start";

function visitorKey(): string {
  try {
    let k = localStorage.getItem("krepton.vk");
    if (!k || k.length < 8) {
      k = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, "");
      localStorage.setItem("krepton.vk", k);
    }
    return k;
  } catch {
    return "anon" + Math.random().toString(36).slice(2, 12);
  }
}

export function track(kind: TrackKind, site: string, extra?: { productId?: string }): void {
  try {
    if (typeof window === "undefined" || !site) return;
    const body = JSON.stringify({
      site, kind, visitorKey: visitorKey(), path: location.pathname.slice(0, 200),
      referrer: document.referrer || undefined, productId: extra?.productId,
    });
    const url = "/api/public/events";
    if (navigator.sendBeacon?.(url, new Blob([body], { type: "application/json" }))) return;
    void fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* tracking must never break the shop */ }
}
