// Shape of editable page content stored in page_sections.content_json.
export type SectionKind = "hero" | "text" | "menu" | "services" | "hours" | "contact" | "products" | "testimonials";

export interface SectionContent {
  heading?: string;
  body?: string;
  items?: { title: string; detail?: string; price?: string }[];
  cta?: { label: string; action: "enquiry" | "whatsapp" | "call" | "buy" | "link"; target?: string };
  imageAssetId?: string;
}

export interface GeneratedSection {
  kind: SectionKind;
  content: SectionContent;
}

export interface GeneratedPage {
  slug: string;
  title: string;
  sections: GeneratedSection[];
}

export interface GeneratedSite {
  pages: GeneratedPage[];
}

export const PLACEHOLDER = /\{\{needs:\s*([a-z_]+)\s*\}\}/g;
