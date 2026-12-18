import type { SectionContent } from "../../_shared/site";

/** Section content as stored. The extra fields are editor-only styling and image details; the API stores any JSON. */
export type EditorContent = SectionContent & {
  layout?: "split" | "centred" | "photo";
  background?: "cream" | "sand" | "plum";
  imageAlt?: string;
  imageDecorative?: boolean;
  /** Your own name for this section, shown in the sections list and used as its page anchor. */
  name?: string;
  /** Which screens show this section. Missing means every screen. */
  show?: Partial<Record<"desktop" | "tablet" | "phone", boolean>>;
};

export const DEVICE_IDS = ["desktop", "tablet", "phone"] as const;
export type DeviceId = (typeof DEVICE_IDS)[number];

export const visibleOn = (c: EditorContent, d: DeviceId) => c.show?.[d] !== false;
export const hiddenOn = (c: EditorContent) => DEVICE_IDS.filter((d) => !visibleOn(c, d));
export const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** Kinds the published-site renderer (apps/worker/src/render) knows about. */
export const KIND_LABEL: Record<string, string> = {
  hero: "Hero",
  text: "Text",
  menu: "Menu",
  services: "Services",
  hours: "Opening hours",
  contact: "Contact",
  products: "Products",
  testimonials: "Testimonials",
};

export const kindLabel = (k: string) => KIND_LABEL[k] ?? k.charAt(0).toUpperCase() + k.slice(1);

export const ADDABLE_KINDS = ["hero", "text", "menu", "services", "hours", "contact", "products", "testimonials"] as const;

export const KIND_HINT: Record<string, string> = {
  hero: "A big opening with your main message",
  text: "A heading and a few lines",
  menu: "Items with prices",
  services: "What you offer",
  hours: "When you are open",
  contact: "How to reach you",
  products: "Show your shop items",
  testimonials: "What customers say",
};

/** Kinds that show a list of items. */
export const ITEM_KINDS = new Set(["menu", "services", "hours", "products", "testimonials"]);

export const ITEM_LABELS: Record<string, { title: string; detail: string; price: string }> = {
  hours: { title: "Day", detail: "Hours", price: "Note" },
  testimonials: { title: "Name", detail: "What they said", price: "Note" },
  services: { title: "Service", detail: "Details", price: "Price" },
  menu: { title: "Item", detail: "Details", price: "Price" },
  products: { title: "Product", detail: "Details", price: "Price" },
};

export const BACKGROUNDS: { id: "cream" | "sand" | "plum"; label: string }[] = [
  { id: "cream", label: "Cream" },
  { id: "sand", label: "Sand" },
  { id: "plum", label: "Plum" },
];

export const LAYOUTS: { id: "split" | "centred" | "photo"; label: string }[] = [
  { id: "split", label: "Split" },
  { id: "centred", label: "Centred" },
  { id: "photo", label: "Full photo" },
];

export const CTA_ACTIONS: { id: NonNullable<SectionContent["cta"]>["action"]; label: string }[] = [
  { id: "enquiry", label: "Open the enquiry form" },
  { id: "whatsapp", label: "Message on WhatsApp" },
  { id: "call", label: "Call" },
  { id: "buy", label: "Go to the shop" },
  { id: "link", label: "Go to a link" },
];

export const ALLOWED_IMAGES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export type Notice = { tone: "success" | "warning" | "critical"; text: string };
