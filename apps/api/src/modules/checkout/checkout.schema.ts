import { z } from "zod";

export const CheckoutSchema = z.object({
  checkoutId: z.string().uuid(), // created by the browser once per checkout: double taps return the same order
  items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(99), variantId: z.string().uuid().optional() })).min(1, "Your basket is empty"),
  discountCode: z.string().trim().max(40).optional(),
  shopper: z.object({ name: z.string().min(1), phone: z.string().min(9), email: z.string().email().optional(), address: z.string().optional() }),
});
export type CheckoutInput = z.infer<typeof CheckoutSchema>;

export const QuoteSchema = CheckoutSchema.pick({ items: true, discountCode: true });
export type QuoteInput = z.infer<typeof QuoteSchema>;

export const PaySchema = z.object({
  phone: z.string().min(9, "Enter your mobile money number"),
  network: z.enum(["mtn", "telecel", "airteltigo"]),
});
export type PayInput = z.infer<typeof PaySchema>;
