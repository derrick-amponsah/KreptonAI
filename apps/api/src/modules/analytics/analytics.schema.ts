import { z } from "zod";

export const EventSchema = z.object({
  site: z.string().min(1).max(253),
  kind: z.enum(["page_view", "product_view", "add_to_cart", "checkout_start"]),
  visitorKey: z.string().min(8).max(64),
  path: z.string().max(200).optional(),
  productId: z.string().uuid().optional(),
  referrer: z.string().max(500).optional(),
});
export type EventInput = z.infer<typeof EventSchema>;

/** Only a coarse source is kept; the referrer URL itself is never stored. */
export function sourceOf(referrer?: string): string {
  if (!referrer) return "direct";
  let host: string;
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { return "direct"; }
  const has = (...n: string[]) => n.some((x) => host === x || host.endsWith(`.${x}`));
  if (has("whatsapp.com", "wa.me")) return "whatsapp";
  if (has("instagram.com")) return "instagram";
  if (has("facebook.com", "fb.com", "fb.me", "m.me")) return "facebook";
  if (host.includes("google.") || has("bing.com", "duckduckgo.com")) return "search";
  return "other";
}
