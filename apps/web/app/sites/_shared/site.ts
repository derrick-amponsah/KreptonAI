// Shared types and helpers for the Sites screens (list, editor, preview, live).
// Shapes mirror the API responses in apps/api/src/modules/{content,ai,claims,preview,publishing}.

export const HOSTED_DOMAIN = "krepton.site";

export interface SectionContent {
  heading?: string;
  body?: string;
  items?: { title: string; detail?: string; price?: string }[];
  cta?: { label: string; action: "enquiry" | "whatsapp" | "call" | "buy" | "link"; target?: string };
  imageAssetId?: string;
}

export type ClaimType = "price" | "hours" | "testimonial" | "contact" | "statistic" | "credential";
export interface Claim { id: string; claimType: ClaimType; detectedText: string; path: string }
export interface Section { id: string; kind: string; position: number; contentJson: SectionContent; claims: Claim[] }
export interface SitePage { id: string; title: string; slug: string; navOrder: number; sections: Section[] }

export interface Suggestion {
  id: string;
  sectionId: string;
  instruction: string;
  proposedJson: SectionContent | null;
  state: "pending" | "applied" | "dismissed";
}

export interface Check {
  id: string;
  label: string;
  status: "passed" | "needs_attention" | "not_enabled";
  detail: string;
  blocking: boolean;
}

export interface PublishStatus {
  address: { subdomain: string; publishState: "live" | "propagating" | "failed"; visibility: "public" | "offline"; servedConfirmedAt: string | null } | null;
  latestRelease: { id: string; version: number; state: "building" | "live" | "failed" | "superseded"; releasedAt: string } | null;
  isLive: boolean;
}

export const CLAIM_LABEL: Record<ClaimType, string> = {
  price: "Price",
  hours: "Hours",
  testimonial: "Testimonial",
  contact: "Contact detail",
  statistic: "Number",
  credential: "Credential",
};

export const siteHost = (subdomain: string) => `${subdomain}.${HOSTED_DOMAIN}`;
export const siteUrl = (subdomain: string) => `https://${siteHost(subdomain)}`;

/** Suggests a free address from the business name, e.g. "Ama's Kitchen" -> "amaskitchen". */
export function suggestSubdomain(name: string) {
  const s = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "").slice(0, 42);
  return s.length >= 3 ? s : "";
}

export function slugify(title: string) {
  return title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "page";
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
