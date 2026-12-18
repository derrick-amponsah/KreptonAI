import type { SectionContent } from "@krepton/shared";
import { esc } from "./escape";
import { renderSection, type SiteContext } from "./render-section";
import { enquiryForm } from "./enquiry-form";
import { SITE_CSS } from "./site-css";

interface PageIn {
  slug: string;
  title: string;
  sections: { kind: string; contentJson: unknown }[];
}

/** Tiny anonymous page-view beacon (no cookies, no external scripts). The API reads the site from the hostname. */
function beacon(): string {
  const api = process.env.API_PUBLIC_URL;
  if (!api) return "";
  const u = JSON.stringify(`${api.replace(/\/$/, "")}/public/events`).replace(/</g, "\\u003c");
  return `<script>try{var k=localStorage.getItem("krepton.vk");if(!k){k=Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem("krepton.vk",k)}navigator.sendBeacon(${u},new Blob([JSON.stringify({site:location.hostname,kind:"page_view",visitorKey:k,path:location.pathname,referrer:document.referrer})],{type:"text/plain"}))}catch(e){}</script>`;
}

type EditorExtras = { name?: string; show?: Partial<Record<"desktop" | "tablet" | "phone", boolean>> };

/** Adds the editor's section name (as a jump link target) and which screens show the section. */
function wrapSection(c: EditorExtras, html: string): string {
  const hide = [c.show?.desktop === false ? "hide-d" : "", c.show?.tablet === false ? "hide-t" : "", c.show?.phone === false ? "hide-p" : ""].filter(Boolean);
  const id = (c.name ?? "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  if (!hide.length && !id) return html;
  return `<div class="blk${hide.length ? ` ${hide.join(" ")}` : ""}"${id ? ` id="${id}"` : ""}>${html}</div>`;
}

/** Builds one complete static HTML page of a release. */
export function renderPage(siteName: string, page: PageIn, nav: { slug: string; title: string }[], site: SiteContext & { enquiryNotice?: string; themeCss?: string }): string {
  const links = nav.map((n) => `<a href="/${n.slug === "home" ? "" : n.slug}">${esc(n.title)}</a>`).join("");
  const ctx = { ...site, siteName };
  const body = page.sections.map((s) => wrapSection(s.contentJson as SectionContent & EditorExtras, renderSection(s.kind, s.contentJson as SectionContent, ctx))).join("\n");
  const form = site.hasEnquiryForm && page.slug === "home" ? enquiryForm(site.enquiryNotice ?? "", siteName) : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(page.title)} · ${esc(siteName)}</title><style>${SITE_CSS}${site.themeCss ?? ""}</style></head>
<body><header><strong>${esc(siteName)}</strong><nav>${links}</nav></header><main>${body}${form}</main>
<footer>${esc(siteName)}</footer>${beacon()}</body></html>`;
}
