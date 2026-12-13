import type { SectionContent } from "@krepton/shared";
import { esc } from "./escape";

export interface SiteContext {
  whatsappUrl?: string;
  phone?: string;
  hasEnquiryForm: boolean;
  /** Storefront in the web app (/shop/<subdomain>); published pages are static, so the basket and checkout live there. */
  shopUrl?: string;
}

function cta(c: SectionContent["cta"], site: SiteContext): string {
  if (!c) return "";
  const href =
    c.action === "whatsapp" ? site.whatsappUrl :
    c.action === "call" ? (site.phone ? `tel:${site.phone}` : undefined) :
    c.action === "enquiry" ? "#enquiry" :
    c.action === "buy" ? site.shopUrl : c.target;
  return href ? `<a class="btn" href="${esc(href)}">${esc(c.label)}</a>` : "";
}

/** Renders one section to semantic, phone-first HTML. */
export function renderSection(kind: string, c: SectionContent, site: SiteContext): string {
  const items = (c.items ?? []).map((i) => `<li><strong>${esc(i.title)}</strong>${i.detail ? ` <span>${esc(i.detail)}</span>` : ""}${i.price ? ` <em>${esc(i.price)}</em>` : ""}</li>`).join("");
  const heading = c.heading ? (kind === "hero" ? `<h1>${esc(c.heading)}</h1>` : `<h2>${esc(c.heading)}</h2>`) : "";
  return `<section class="s-${esc(kind)}">${heading}${c.body ? `<p>${esc(c.body)}</p>` : ""}${items ? `<ul>${items}</ul>` : ""}${cta(c.cta, site)}</section>`;
}
