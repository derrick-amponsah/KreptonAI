import type { BriefInput } from "./brief.schema";

export interface MissingFact {
  field: string;
  reason: string;
}

/** Facts the chosen main action can't work without (BRF-02). Shown with a reason. */
export function missingFacts(b: Pick<BriefInput, "mainAction" | "contact">): MissingFact[] {
  const out: MissingFact[] = [];
  if (b.mainAction === "whatsapp" && !b.contact.whatsapp) out.push({ field: "contact.whatsapp", reason: "We need this for the “Order on WhatsApp” button." });
  if (b.mainAction === "call" && !b.contact.phone) out.push({ field: "contact.phone", reason: "We need a phone number for the “Call us” button." });
  if (b.mainAction === "enquiry" && !b.contact.email) out.push({ field: "contact.email", reason: "Enquiries are sent to this email address." });
  return out;
}
