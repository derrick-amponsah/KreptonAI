import { z } from "zod";

export const ManualOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.string().uuid(),
    quantity: z.number().int().min(1).max(999),
    variantId: z.string().uuid().optional(),
  })).min(1).max(50),
  shopper: z.object({
    name: z.string().trim().min(1, "Enter the customer's name").max(120),
    phone: z.string().trim().min(5, "Enter a phone number").max(40),
    email: z.string().trim().email().max(160).optional().or(z.literal("").transform(() => undefined)),
    address: z.string().trim().max(300).optional(),
  }),
  paid: z.boolean(),
  note: z.string().trim().max(500).optional(),
});
export type ManualOrderInput = z.infer<typeof ManualOrderSchema>;

export const BulkFulfilSchema = z.object({
  orderIds: z.array(z.string().uuid()).min(1).max(100),
  state: z.enum(["in_progress", "fulfilled", "cancelled"]),
});
export type BulkFulfilInput = z.infer<typeof BulkFulfilSchema>;
