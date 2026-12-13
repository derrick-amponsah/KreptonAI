import type { Tx } from "@krepton/db";
import type { RequestContext } from "../../common/request-context";

export const SECTION_KINDS = ["hero", "text", "menu", "services", "hours", "contact", "products", "testimonials"] as const;

export const KIND_LABEL: Record<string, string> = {
  hero: "Hero", text: "Text", menu: "Menu", services: "Services", hours: "Opening hours", contact: "Contact", products: "Products", testimonials: "Testimonials",
};

/** Sensible starting content per section kind (matches the editor's content shapes). */
export function defaultContent(kind: string): Record<string, unknown> {
  switch (kind) {
    case "hero": return { heading: "Your headline", body: "Say in one line what you do.", layout: "split", background: "cream" };
    case "text": return { heading: "About us", body: "Write a few lines here." };
    case "menu": return { heading: "Menu", items: [{ title: "Item", detail: "", price: "" }] };
    case "services": return { heading: "Our services", items: [{ title: "Service", detail: "", price: "" }] };
    case "hours": return { heading: "Opening hours", items: [{ title: "Monday to Friday", detail: "8am to 6pm" }] };
    case "contact": return { heading: "Get in touch", body: "Tell people how to reach you.", cta: { label: "Send an enquiry", action: "enquiry" } };
    case "products": return { heading: "Our products", body: "" };
    case "testimonials": return { heading: "What customers say", items: [{ title: "Customer name", detail: "What they said" }] };
    default: return {};
  }
}

/** Appends a draft change row and marks the project as having unpublished edits. */
export async function recordChange(
  tx: Tx,
  ctx: RequestContext,
  projectId: string,
  c: { area: string; summary: string; beforeText?: string | null; afterText?: string | null },
) {
  await tx.draftChange.create({
    data: { workspaceId: ctx.workspaceId, projectId, area: c.area, summary: c.summary, beforeText: c.beforeText ?? null, afterText: c.afterText ?? null, authorUserId: ctx.userId },
  });
  await tx.project.update({ where: { id: projectId }, data: { hasUnpublished: true } });
}
