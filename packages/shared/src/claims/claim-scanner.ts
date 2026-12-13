import type { BriefFacts, DetectedClaim } from "./claim-types";
import { CLAIM_PATTERNS } from "./patterns";
import type { SectionContent } from "../site-types";

const norm = (s: string) => s.toLowerCase().replace(/[\s,.]/g, "");
const digits = (s: string) => s.replace(/\D/g, "").replace(/^233/, "0");

function isBacked(claim: DetectedClaim, facts: BriefFacts): boolean {
  switch (claim.type) {
    case "price":
      return facts.prices.some((p) => norm(p) === norm(claim.text));
    case "contact":
      return facts.phoneNumbers.some((p) => digits(p) === digits(claim.text));
    case "hours":
      return !!facts.hours && norm(facts.hours).includes(norm(claim.text));
    case "testimonial":
      return facts.testimonials.some((t) => norm(claim.text).includes(norm(t).slice(0, 20)));
    default:
      return false; // statistics and credentials always need owner confirmation
  }
}

function walk(value: unknown, path: string, out: { path: string; text: string }[]) {
  if (typeof value === "string") out.push({ path, text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}.${i}`, out));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k, out);
}

/** Returns every claim in the section that the brief doesn't back up. */
export function scanSection(content: SectionContent, facts: BriefFacts): DetectedClaim[] {
  const strings: { path: string; text: string }[] = [];
  walk(content, "", strings);
  const found: DetectedClaim[] = [];
  for (const s of strings) {
    for (const { type, regex } of CLAIM_PATTERNS) {
      for (const m of s.text.matchAll(new RegExp(regex.source, regex.flags))) {
        const claim = { type, text: m[0].trim(), path: s.path };
        if (!isBacked(claim, facts) && !found.some((f) => f.path === claim.path && f.text === claim.text)) {
          found.push(claim);
        }
      }
    }
  }
  return found;
}
