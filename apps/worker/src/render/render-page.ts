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

/** Builds one complete static HTML page of a release. */
export function renderPage(siteName: string, page: PageIn, nav: { slug: string; title: string }[], site: SiteContext & { enquiryNotice?: string }): string {
  const links = nav.map((n) => `<a href="/${n.slug === "home" ? "" : n.slug}">${esc(n.title)}</a>`).join("");
  const body = page.sections.map((s) => renderSection(s.kind, s.contentJson as SectionContent, site)).join("\n");
  const form = site.hasEnquiryForm && page.slug === "home" ? enquiryForm(site.enquiryNotice ?? "") : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(page.title)} · ${esc(siteName)}</title><style>${SITE_CSS}</style></head>
<body><header><strong>${esc(siteName)}</strong><nav>${links}</nav></header><main>${body}${form}</main>
<footer>${esc(siteName)}</footer></body></html>`;
}
