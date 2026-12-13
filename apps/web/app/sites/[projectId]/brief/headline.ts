/** Builds the hero-headline preview from owner-supplied brief facts only (nothing invented). */
export function previewHeadline(b: { businessName?: string | null; purpose?: string | null; audience?: string | null; address?: string | null }): string {
  const purpose = b.purpose?.trim().replace(/[.!]+$/, "");
  const audience = b.audience?.trim().replace(/[.!]+$/, "");
  const place = b.address?.split(",")[0]?.trim();
  if (!purpose && !audience) return b.businessName?.trim() ?? "";
  let out = purpose ? capitalise(purpose) : capitalise(b.businessName?.trim() || "We serve");
  if (audience) out += ` for ${lowerFirst(audience)}`;
  if (place && !out.toLowerCase().includes(place.toLowerCase())) out += ` in ${place}`;
  return out;
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// Keep proper nouns and acronyms ("East Legon", "NGOs") intact; only lower a plain leading word.
const lowerFirst = (s: string) => (/^[A-Z][a-z]+\b/.test(s) && !/^[A-Z][a-z]+ [A-Z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

export const ACTION_LABELS = {
  whatsapp: "Order on WhatsApp",
  enquiry: "Send an enquiry",
  call: "Call us",
  buy: "Buy online",
} as const;
export type MainAction = keyof typeof ACTION_LABELS;
