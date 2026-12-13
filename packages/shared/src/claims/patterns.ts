import type { ClaimType } from "./claim-types";

// Deterministic detectors for content the AI must not invent (KRE-GEN-01, design review 9.5).
export const CLAIM_PATTERNS: { type: ClaimType; regex: RegExp }[] = [
  { type: "price", regex: /(?:GHS|GH₵|₵|\$|USD)\s?\d[\d,]*(?:\.\d{1,2})?/gi },
  { type: "hours", regex: /\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\b[^.\n]{0,40}?\d{1,2}(?::\d{2})?\s?(?:am|pm)/gi },
  { type: "hours", regex: /\b\d{1,2}(?::\d{2})?\s?(?:am|pm)\s?(?:-|–|to)\s?\d{1,2}(?::\d{2})?\s?(?:am|pm)\b/gi },
  { type: "contact", regex: /(?:\+233|0)\s?\d{2}\s?\d{3}\s?\d{4}/g },
  { type: "statistic", regex: /\b\d+(?:\.\d+)?\s?%|\b\d{2,}[,\d]*\+?\s(?:customers|clients|orders|years)\b/gi },
  { type: "credential", regex: /\b(?:award[- ]winning|certified|accredited|licensed|no\.\s?1|number one|best in)\b/gi },
  { type: "testimonial", regex: /[“"][^”"]{12,}[”"]\s?[–-]\s?[A-Z][\w.]*/g },
];
