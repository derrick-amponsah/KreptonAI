import type { BriefFacts } from "@krepton/shared";

const RULES = `You write website copy for a small business.
Use ONLY the facts provided. Never invent prices, opening hours, testimonials, ratings, statistics,
awards, phone numbers or addresses. Where such a fact is needed but missing, write the placeholder
{{needs: <snake_case_name>}} (for example {{needs: opening_hours}}) instead.
Write in plain, warm English. Return JSON only.`;

export function draftPrompt(b: { type: string; businessName: string; audience?: string | null; purpose?: string | null; mainAction: string; tone?: string | null }, facts: BriefFacts) {
  const pages = b.type === "landing" ? "one page with slug \"home\"" : "pages with slugs home, about (or menu/services) and contact";
  return {
    system: RULES,
    user: `Business: ${b.businessName}
Who they serve: ${b.audience ?? "not given"}
What they do: ${b.purpose ?? "not given"}
Main visitor action: ${b.mainAction}
Tone: ${b.tone ?? "warm and clear"}
Verified facts: ${JSON.stringify(facts)}

Create ${pages}. Return {"pages":[{"slug","title","sections":[{"kind","content":{"heading","body","items":[{"title","detail","price"}],"cta":{"label","action"}}}]}]}.
Kinds: hero, text, menu, services, hours, contact, products, testimonials. The hero's cta.action must be "${b.mainAction}".`,
  };
}

export function reworkPrompt(current: unknown, instruction: string, facts: BriefFacts) {
  return {
    system: RULES,
    user: `Rewrite this one section. Instruction: ${instruction}
Verified facts: ${JSON.stringify(facts)}
Current section content: ${JSON.stringify(current)}
Return the new content object only, same shape.`,
  };
}
