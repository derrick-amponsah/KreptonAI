import { z } from "zod";

export const UpdateCustomerSchema = z.object({
  notes: z.string().max(2000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  city: z.string().trim().max(80).nullable().optional(),
});
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>;

export const MessageCustomerSchema = z.object({
  body: z.string().trim().min(1, "Write a message").max(4000),
  channel: z.enum(["email", "whatsapp"]),
});
export type MessageCustomerInput = z.infer<typeof MessageCustomerSchema>;
