import type { BriefFacts } from "@krepton/shared";

interface BriefRow {
  businessName: string;
  contactJson: unknown;
  factsJson: unknown;
}

/** Converts the stored brief into the facts the claim scanner may treat as verified. */
export function briefFacts(b: BriefRow): BriefFacts {
  const c = (b.contactJson ?? {}) as { phone?: string; whatsapp?: string; address?: string };
  const f = (b.factsJson ?? {}) as { prices?: string[]; hours?: string; testimonials?: string[] };
  return {
    businessName: b.businessName,
    phoneNumbers: [c.phone, c.whatsapp].filter((x): x is string => !!x),
    prices: f.prices ?? [],
    hours: f.hours,
    testimonials: f.testimonials ?? [],
    addresses: c.address ? [c.address] : [],
  };
}
