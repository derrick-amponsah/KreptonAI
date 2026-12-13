export type ClaimType = "price" | "hours" | "testimonial" | "contact" | "statistic" | "credential";

export interface DetectedClaim {
  type: ClaimType;
  text: string;
  /** Path inside the section content, e.g. "items.2.price" */
  path: string;
}

/** Facts the owner supplied in the brief. Only these may appear unflagged. */
export interface BriefFacts {
  businessName: string;
  phoneNumbers: string[];
  prices: string[];
  hours?: string;
  testimonials: string[];
  addresses: string[];
}
