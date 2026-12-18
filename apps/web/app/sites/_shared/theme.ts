/**
 * Site-wide design: presets, colours, fonts and shape. Pure data and functions with no imports,
 * so the API, the worker (published CSS) and the web editor preview all read the same choices.
 * apps/web/app/sites/_shared/theme.ts is a verbatim copy of this file (the web app does not
 * depend on @krepton/shared). Keep the two identical.
 * Only fixed choices and a validated hex colour are ever stored, so a theme can never inject CSS.
 */

export const FONTS = {
  system: { label: "Clean sans", stack: 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif' },
  humanist: { label: "Friendly", stack: '"Trebuchet MS","Gill Sans","Gill Sans MT",Calibri,sans-serif' },
  rounded: { label: "Rounded", stack: '"Arial Rounded MT Bold","Segoe UI Rounded",Nunito,system-ui,sans-serif' },
  serif: { label: "Classic serif", stack: 'Georgia,Cambria,"Times New Roman",serif' },
  editorial: { label: "Editorial", stack: '"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif' },
  mono: { label: "Typewriter", stack: 'ui-monospace,"SF Mono",Menlo,Consolas,monospace' },
} as const;
export type FontKey = keyof typeof FONTS;

export const SURFACES = {
  white: { label: "White", bg: "#FFFFFF", text: "#172033", muted: "#526078", border: "#DCE2EC", card: "#F6F8FB" },
  cream: { label: "Cream", bg: "#FBF6EC", text: "#2B2118", muted: "#6B5B4B", border: "#E7DAC3", card: "#F3EAD7" },
  sand: { label: "Sand", bg: "#F3EBDD", text: "#2A2218", muted: "#6A5C48", border: "#DDCFB6", card: "#EADFCB" },
  sky: { label: "Sky", bg: "#F1F7FD", text: "#0F2236", muted: "#4A6178", border: "#D3E3F2", card: "#E3EEF9" },
  mint: { label: "Mint", bg: "#F0F8F3", text: "#10281D", muted: "#47645A", border: "#CFE6D8", card: "#E0F0E6" },
  blush: { label: "Blush", bg: "#FDF3F4", text: "#33141C", muted: "#7A4E58", border: "#F1D5DA", card: "#F9E4E7" },
  slate: { label: "Slate", bg: "#E9EDF2", text: "#16202C", muted: "#4B586A", border: "#CAD2DD", card: "#DDE3EA" },
  charcoal: { label: "Dark", bg: "#14171C", text: "#F2F4F7", muted: "#A8B0BC", border: "#2D333D", card: "#1E232B" },
} as const;
export type SurfaceKey = keyof typeof SURFACES;

export const RADII = { square: { label: "Sharp", px: 0 }, soft: { label: "Soft", px: 8 }, round: { label: "Round", px: 16 }, pill: { label: "Pill", px: 999 } } as const;
export type RadiusKey = keyof typeof RADII;

export const BUTTONS = { solid: "Solid", outline: "Outline", soft: "Soft tint" } as const;
export type ButtonKey = keyof typeof BUTTONS;

export const SPACINGS = { compact: { label: "Compact", px: 20 }, comfortable: { label: "Comfortable", px: 32 }, airy: { label: "Airy", px: 56 } } as const;
export type SpacingKey = keyof typeof SPACINGS;

export const WIDTHS = { narrow: { label: "Narrow", px: 760 }, standard: { label: "Standard", px: 960 }, wide: { label: "Wide", px: 1180 } } as const;
export type WidthKey = keyof typeof WIDTHS;

export const HEADERS = { line: "Line below", filled: "Coloured bar", plain: "Plain" } as const;
export type HeaderKey = keyof typeof HEADERS;

export const ACCENTS = [
  "#4338CA", "#2563EB", "#0891B2", "#0F766E", "#15803D", "#65A30D",
  "#CA8A04", "#EA580C", "#DC2626", "#DB2777", "#9333EA", "#334155",
] as const;

export interface SiteTheme {
  preset: string; // a preset id, or "custom" once any choice is changed
  accent: string; // #RRGGBB
  surface: SurfaceKey;
  font: FontKey;
  headingFont: FontKey;
  radius: RadiusKey;
  button: ButtonKey;
  spacing: SpacingKey;
  width: WidthKey;
  header: HeaderKey;
}

type Look = Omit<SiteTheme, "preset">;
const L = (accent: string, surface: SurfaceKey, font: FontKey, headingFont: FontKey, radius: RadiusKey, button: ButtonKey, spacing: SpacingKey, width: WidthKey, header: HeaderKey): Look =>
  ({ accent, surface, font, headingFont, radius, button, spacing, width, header });

/** "classic" matches how published sites looked before themes existed, so existing sites don't change. */
export const PRESETS: { id: string; label: string; note: string; look: Look }[] = [
  { id: "classic", label: "Classic", note: "Clean and neutral", look: L("#4338CA", "white", "system", "system", "soft", "solid", "comfortable", "standard", "line") },
  { id: "forest", label: "Forest", note: "Calm and natural", look: L("#15803D", "mint", "humanist", "serif", "soft", "solid", "comfortable", "standard", "line") },
  { id: "sunset", label: "Sunset", note: "Warm and welcoming", look: L("#EA580C", "cream", "humanist", "rounded", "round", "solid", "airy", "standard", "plain") },
  { id: "ocean", label: "Ocean", note: "Fresh and trustworthy", look: L("#2563EB", "sky", "system", "system", "round", "solid", "comfortable", "wide", "filled") },
  { id: "berry", label: "Berry", note: "Bold and playful", look: L("#9333EA", "blush", "rounded", "rounded", "pill", "solid", "comfortable", "standard", "plain") },
  { id: "midnight", label: "Midnight", note: "Dark and modern", look: L("#38BDF8", "charcoal", "system", "system", "soft", "outline", "comfortable", "standard", "line") },
  { id: "sandstone", label: "Sandstone", note: "Earthy and crafted", look: L("#B45309", "sand", "editorial", "editorial", "square", "outline", "airy", "narrow", "line") },
  { id: "mono", label: "Mono", note: "Minimal and sharp", look: L("#111827", "white", "mono", "mono", "square", "solid", "compact", "narrow", "plain") },
  { id: "rose", label: "Rose", note: "Soft and elegant", look: L("#DB2777", "blush", "serif", "editorial", "round", "soft", "airy", "narrow", "plain") },
  { id: "gold", label: "Gold", note: "Premium and classic", look: L("#CA8A04", "charcoal", "editorial", "serif", "square", "solid", "airy", "standard", "line") },
  { id: "market", label: "Market", note: "Busy and friendly", look: L("#DC2626", "white", "humanist", "humanist", "soft", "solid", "compact", "wide", "filled") },
  { id: "studio", label: "Studio", note: "Quiet and editorial", look: L("#334155", "slate", "system", "serif", "soft", "outline", "airy", "standard", "plain") },
];

export const DEFAULT_THEME: SiteTheme = { preset: "classic", ...PRESETS[0]!.look };

const HEX = /^#[0-9a-fA-F]{6}$/;
const pick = <T extends string>(v: unknown, allowed: Record<string, unknown>, fallback: T): T => (typeof v === "string" && Object.prototype.hasOwnProperty.call(allowed, v) ? (v as T) : fallback);

/** Turns anything stored (or sent) into a safe, complete theme. */
export function normaliseTheme(raw: unknown): SiteTheme {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_THEME;
  const preset = typeof r.preset === "string" && (r.preset === "custom" || PRESETS.some((p) => p.id === r.preset)) ? r.preset : d.preset;
  return {
    preset,
    accent: typeof r.accent === "string" && HEX.test(r.accent) ? r.accent.toUpperCase() : d.accent,
    surface: pick(r.surface, SURFACES, d.surface),
    font: pick(r.font, FONTS, d.font),
    headingFont: pick(r.headingFont, FONTS, d.headingFont),
    radius: pick(r.radius, RADII, d.radius),
    button: pick(r.button, BUTTONS, d.button),
    spacing: pick(r.spacing, SPACINGS, d.spacing),
    width: pick(r.width, WIDTHS, d.width),
    header: pick(r.header, HEADERS, d.header),
  };
}

export function applyPreset(id: string): SiteTheme {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]!;
  return { preset: p.id, ...p.look };
}

/** Black or white text, whichever reads better on the accent colour. */
export function onAccent(hex: string): "#FFFFFF" | "#111827" {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  const lum = 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
  return lum > 0.4 ? "#111827" : "#FFFFFF";
}

/** CSS custom properties for a theme. The editor preview sets these inline; the published CSS uses the same values. */
export function themeVars(t: SiteTheme): Record<string, string> {
  const s = SURFACES[t.surface];
  return {
    "--t-accent": t.accent, "--t-on-accent": onAccent(t.accent),
    "--t-bg": s.bg, "--t-text": s.text, "--t-muted": s.muted, "--t-border": s.border, "--t-card": s.card,
    "--t-radius": `${RADII[t.radius].px}px`, "--t-pad": `${SPACINGS[t.spacing].px}px`, "--t-width": `${WIDTHS[t.width].px}px`,
    "--t-font": FONTS[t.font].stack, "--t-head-font": FONTS[t.headingFont].stack,
  };
}

/** Extra CSS for a published site, added after the base styles. */
export function themeCss(raw: unknown): string {
  const t = normaliseTheme(raw);
  const v = themeVars(t);
  const vars = Object.entries(v).map(([k, val]) => `${k}:${val}`).join(";");
  const btn =
    t.button === "outline" ? ".btn{background:transparent;color:var(--t-accent);border:2px solid var(--t-accent)}"
    : t.button === "soft" ? ".btn{background:color-mix(in srgb,var(--t-accent) 16%,transparent);color:var(--t-accent)}"
    : ".btn{background:var(--t-accent);color:var(--t-on-accent)}";
  const head =
    t.header === "filled" ? "header{background:var(--t-accent);color:var(--t-on-accent);border-bottom:0}header nav a{color:var(--t-on-accent)}"
    : t.header === "plain" ? "header{border-bottom:0}" : "";
  const r = "min(var(--t-radius),24px)";
  return `:root{${vars}}body{font-family:var(--t-font);color:var(--t-text);background:var(--t-bg)}h1,h2{font-family:var(--t-head-font)}`
    + `header{border-bottom-color:var(--t-border)}nav a,em,.notice,footer{color:var(--t-muted)}main{max-width:var(--t-width)}`
    + `section{padding-top:var(--t-pad);padding-bottom:var(--t-pad);border-bottom-color:var(--t-border)}`
    + `.btn{border-radius:var(--t-radius)}${btn}${head}`
    + `input,textarea{border-radius:${r};border-color:var(--t-border);background:var(--t-card);color:var(--t-text);font-family:var(--t-font)}`
    + `.s-img{border-radius:${r}}section.bg-cream,section.bg-sand,section.bg-plum,section.l-photo{border-radius:${r}}`;
}

/* ------------------------------------------------------------------ Starter templates */

export interface TemplateSection { kind: string; content: Record<string, unknown> }
export interface TemplatePage { title: string; slug: string; sections: TemplateSection[] }
export interface SiteTemplate {
  id: string;
  name: string;
  blurb: string;
  bestFor: string;
  /** Needs an online shop, so it is only offered to stores. */
  store?: boolean;
  theme: SiteTheme;
  pages: TemplatePage[];
}

const sec = (kind: string, content: Record<string, unknown>): TemplateSection => ({ kind, content });
const enquire = { label: "Send an enquiry", action: "enquiry" };
const item = (title: string, detail: string, price = "") => ({ title, detail, price });
const th = (id: string, over: Partial<SiteTheme> = {}): SiteTheme => ({ ...applyPreset(id), ...over });
const contactPage = (extra = ""): TemplatePage => ({ title: "Contact", slug: "contact", sections: [sec("contact", { heading: "Get in touch", body: `Tell people how to reach {business}.${extra}`, cta: enquire })] });

/**
 * Starting points. The wording is deliberately generic and makes no claims about the business
 * (no prices, hours or promises), so nothing false can be published by accident. {business} is
 * replaced with the business name from the brief.
 */
export const TEMPLATES: SiteTemplate[] = [
  {
    id: "food", name: "Food & catering", blurb: "A menu, opening hours and an easy way to order.", bestFor: "Restaurants, chop bars, bakers, caterers",
    theme: th("sunset"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "Welcome to {business}", body: "Say in one line what you cook and who it is for.", layout: "split", background: "cream", cta: enquire }),
        sec("menu", { heading: "Favourites", items: [item("Dish one", "Describe it in a few words"), item("Dish two", "Describe it in a few words"), item("Dish three", "Describe it in a few words")] }),
        sec("testimonials", { heading: "What customers say", items: [item("Customer name", "Add something a real customer told you")] }),
        sec("hours", { heading: "Opening hours", items: [item("Monday to Friday", "Add your hours"), item("Weekends", "Add your hours")] }),
        sec("contact", { heading: "Order or ask us anything", body: "Tell people how to reach {business}.", cta: enquire }),
      ] },
      { title: "Menu", slug: "menu", sections: [sec("menu", { heading: "Our menu", items: [item("Item", "Describe it"), item("Item", "Describe it"), item("Item", "Describe it")] })] },
      contactPage(),
    ],
  },
  {
    id: "beauty", name: "Salon & beauty", blurb: "Services, happy customers and a booking enquiry.", bestFor: "Hair, nails, barbers, spas, makeup artists",
    theme: th("rose"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "{business}", body: "Say in one line how you help people look and feel their best.", layout: "centred", background: "sand", cta: { label: "Ask about a booking", action: "enquiry" } }),
        sec("services", { heading: "Services", items: [item("Service one", "What is included"), item("Service two", "What is included"), item("Service three", "What is included")] }),
        sec("testimonials", { heading: "Kind words", items: [item("Customer name", "Add something a real customer told you")] }),
        sec("contact", { heading: "Book or ask a question", body: "Tell people how to reach {business}.", cta: enquire }),
      ] },
      { title: "Services", slug: "services", sections: [sec("services", { heading: "What we offer", items: [item("Service", "What is included"), item("Service", "What is included")] })] },
      contactPage(),
    ],
  },
  {
    id: "shop", name: "Online shop", blurb: "Show your products and let people buy.", bestFor: "Anyone selling products online", store: true,
    theme: th("ocean"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "Shop {business}", body: "Say in one line what you sell and who it is for.", layout: "split", background: "cream", cta: { label: "Shop now", action: "buy" } }),
        sec("products", { heading: "Our products", body: "" }),
        sec("text", { heading: "Delivery and returns", body: "Explain how orders reach customers and what happens if something is wrong." }),
        sec("testimonials", { heading: "What customers say", items: [item("Customer name", "Add something a real customer told you")] }),
        sec("contact", { heading: "Questions?", body: "Tell people how to reach {business}.", cta: enquire }),
      ] },
      { title: "About", slug: "about", sections: [sec("text", { heading: "About {business}", body: "Tell your story: who you are and why you started." })] },
      contactPage(),
    ],
  },
  {
    id: "tailor", name: "Tailor & craft studio", blurb: "Show your work and take custom orders.", bestFor: "Tailors, seamstresses, makers, designers",
    theme: th("sandstone"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "Made for you by {business}", body: "Say in one line what you make and what makes it special.", layout: "split", background: "sand", cta: enquire }),
        sec("services", { heading: "What we make", items: [item("Item one", "Describe it"), item("Item two", "Describe it"), item("Item three", "Describe it")] }),
        sec("text", { heading: "How it works", body: "Explain the steps from first message to finished piece." }),
        sec("testimonials", { heading: "Happy customers", items: [item("Customer name", "Add something a real customer told you")] }),
        sec("contact", { heading: "Start an order", body: "Tell people how to reach {business}.", cta: enquire }),
      ] },
      contactPage(),
    ],
  },
  {
    id: "pro", name: "Professional services", blurb: "Explain what you do and win trust.", bestFor: "Consultants, accountants, lawyers, trainers, agencies",
    theme: th("studio"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "{business}", body: "Say in one line who you help and how.", layout: "centred", background: "cream", cta: { label: "Book a conversation", action: "enquiry" } }),
        sec("services", { heading: "How we can help", items: [item("Service one", "Who it is for"), item("Service two", "Who it is for"), item("Service three", "Who it is for")] }),
        sec("testimonials", { heading: "Clients say", items: [item("Client name", "Add something a real client told you")] }),
        sec("contact", { heading: "Let us talk", body: "Tell people how to reach {business}.", cta: enquire }),
      ] },
      { title: "About", slug: "about", sections: [sec("text", { heading: "About {business}", body: "Introduce yourself and your experience." })] },
      contactPage(),
    ],
  },
  {
    id: "community", name: "Church & community", blurb: "Service times, a welcome and how to find you.", bestFor: "Churches, clubs, schools, associations",
    theme: th("forest"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "Welcome to {business}", body: "Say in one line who you are and who is welcome.", layout: "centred", background: "cream", cta: { label: "Get in touch", action: "enquiry" } }),
        sec("hours", { heading: "When we meet", items: [item("Day and time", "Add your meeting times"), item("Day and time", "Add your meeting times")] }),
        sec("text", { heading: "About us", body: "Share what you believe in and what a first visit is like." }),
        sec("contact", { heading: "Find us", body: "Add your address and how to reach {business}.", cta: enquire }),
      ] },
      contactPage(),
    ],
  },
  {
    id: "landing", name: "One-page landing", blurb: "Everything on a single page.", bestFor: "A new idea, an event or a quick launch",
    theme: th("midnight"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "{business}", body: "Say what you offer in one clear line.", layout: "centred", background: "plum", cta: enquire }),
        sec("text", { heading: "Why it matters", body: "Explain the problem you solve in two or three lines." }),
        sec("services", { heading: "What you get", items: [item("Benefit one", "Explain it"), item("Benefit two", "Explain it"), item("Benefit three", "Explain it")] }),
        sec("testimonials", { heading: "What people say", items: [item("Name", "Add something a real person told you")] }),
        sec("contact", { heading: "Get started", body: "Tell people how to reach {business}.", cta: enquire }),
      ] },
    ],
  },
  {
    id: "starter", name: "Simple starter", blurb: "A clean base to build on from scratch.", bestFor: "Anything. Start simple and add what you need",
    theme: th("classic"),
    pages: [
      { title: "Home", slug: "home", sections: [
        sec("hero", { heading: "{business}", body: "Say in one line what you do.", layout: "split", background: "cream", cta: enquire }),
        sec("text", { heading: "About us", body: "Write a few lines about {business}." }),
        sec("contact", { heading: "Get in touch", body: "Tell people how to reach {business}.", cta: enquire }),
      ] },
    ],
  },
];

/** Replaces {business} in every string of a template's content. */
export function fillBusiness<T>(value: T, business: string): T {
  if (typeof value === "string") return value.split("{business}").join(business) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => fillBusiness(v, business)) as unknown as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillBusiness(v, business)])) as T;
  return value;
}
