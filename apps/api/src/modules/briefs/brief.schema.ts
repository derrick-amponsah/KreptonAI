import { z } from "zod";

export const BriefSchema = z.object({
  businessName: z.string().min(1, "Enter your business name"),
  audience: z.string().optional(),
  purpose: z.string().optional(),
  mainAction: z.enum(["enquiry", "call", "whatsapp", "buy"]),
  contact: z.object({ phone: z.string().optional(), whatsapp: z.string().optional(), email: z.string().email().optional(), address: z.string().optional() }).default({}),
  facts: z.object({ prices: z.array(z.string()).default([]), hours: z.string().optional(), testimonials: z.array(z.string()).default([]) }).default({}),
  tone: z.string().optional(),
  logoAssetId: z.string().uuid().optional(),
});
export type BriefInput = z.infer<typeof BriefSchema>;
