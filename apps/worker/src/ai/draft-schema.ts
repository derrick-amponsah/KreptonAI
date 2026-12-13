import { z } from "zod";

// Validates AI output before anything reaches the editor (GEN-01).
export const SectionContentSchema = z.object({
  heading: z.string().max(200).optional(),
  body: z.string().max(3000).optional(),
  items: z.array(z.object({ title: z.string(), detail: z.string().optional(), price: z.string().optional() })).max(30).optional(),
  cta: z.object({ label: z.string().max(60), action: z.enum(["enquiry", "whatsapp", "call", "buy", "link"]), target: z.string().optional() }).optional(),
});

export const DraftSchema = z.object({
  pages: z.array(z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    title: z.string().min(1).max(80),
    sections: z.array(z.object({
      kind: z.enum(["hero", "text", "menu", "services", "hours", "contact", "products", "testimonials"]),
      content: SectionContentSchema,
    })).min(1).max(12),
  })).min(1).max(8),
});
