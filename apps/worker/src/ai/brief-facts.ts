import type { BriefFacts } from "@krepton/shared";

export function briefFacts(b: { businessName: string; contactJson: unknown; factsJson: unknown }): BriefFacts {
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
