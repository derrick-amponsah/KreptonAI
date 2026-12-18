import type { SectionContent } from "@krepton/shared";
import { esc } from "./escape";

export interface SiteContext {
  whatsappUrl?: string;
  /** The verified number behind the WhatsApp button, shown so visitors know who they will message. */
  whatsappDisplay?: string;
  siteName?: string;
  phone?: string;
  hasEnquiryForm: boolean;
  /** Storefront in the web app (/shop/<subdomain>); published pages are static, so the basket and checkout live there. */
  shopUrl?: string;
  /** Public URL (inside the release folder) per image asset id, for sections that reference an image. */
  assetUrls?: Record<string, string>;
}

/** Editor-only styling and image details stored beside the text fields. */
type Extras = SectionContent & { layout?: string; background?: string; imageAlt?: string; imageDecorative?: boolean };

const LAYOUTS: Record<string, string> = { split: "split", centered: "centered", centred: "centered", photo: "photo" };
const BACKGROUNDS = new Set(["cream", "sand", "plum"]);

function cta(c: SectionContent["cta"], site: SiteContext): string {
  if (!c) return "";
  const href =
    c.action === "whatsapp" ? site.whatsappUrl :
    c.action === "call" ? (site.phone ? `tel:${site.phone}` : undefined) :
    c.action === "enquiry" ? "#enquiry" :
    c.action === "buy" ? site.shopUrl : c.target;
  if (!href) return "";
  const button = `<a class="btn" href="${esc(href)}">${esc(c.label)}</a>`;
  if (c.action !== "whatsapp") return button;
  // KRE-ENQ-02: say who the chat opens with, and offer another way to get in touch.
  const alt = site.phone ? `call ${esc(site.phone)}` : site.hasEnquiryForm ? "use the enquiry form below" : "";
  const to = `${site.siteName ? `${esc(site.siteName)} ` : ""}${site.whatsappDisplay ? `(${esc(site.whatsappDisplay)})` : ""}`.trim();
  return `${button}<p class="notice">Opens a WhatsApp chat${to ? ` with ${to}` : ""}.${alt ? ` Prefer not to use WhatsApp? You can ${alt}.` : ""}</p>`;
}

/** Renders one section to semantic, phone-first HTML. */
export function renderSection(kind: string, c: SectionContent, site: SiteContext): string {
  const x = c as Extras;
  const items = (c.items ?? []).map((i) => `<li><strong>${esc(i.title)}</strong>${i.detail ? ` <span>${esc(i.detail)}</span>` : ""}${i.price ? ` <em>${esc(i.price)}</em>` : ""}</li>`).join("");
  const heading = c.heading ? (kind === "hero" ? `<h1>${esc(c.heading)}</h1>` : `<h2>${esc(c.heading)}</h2>`) : "";
  const text = `${heading}${c.body ? `<p>${esc(c.body)}</p>` : ""}${items ? `<ul>${items}</ul>` : ""}${cta(c.cta, site)}`;

  const layout = LAYOUTS[String(x.layout)];
  const background = BACKGROUNDS.has(String(x.background)) ? String(x.background) : undefined;
  const src = x.imageAssetId ? site.assetUrls?.[x.imageAssetId] : undefined;
  if (!layout && !background && !src) return `<section class="s-${esc(kind)}">${text}</section>`;

  const alt = x.imageDecorative ? "" : x.imageAlt ?? "";
  const img = src ? `<img class="s-img" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : "";
  const classes = [`s-${esc(kind)}`, layout ? `l-${layout}` : "", background ? `bg-${background}` : "", src ? "has-img" : ""].filter(Boolean).join(" ");
  // Photo layout puts the image behind the text; the other layouts keep text and image side by side or stacked.
  return layout === "photo" && src
    ? `<section class="${classes}">${img}<div class="s-text">${text}</div></section>`
    : `<section class="${classes}"><div class="s-text">${text}</div>${img}</section>`;
}
