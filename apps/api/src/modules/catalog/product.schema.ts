import { z } from "zod";
import { CURRENCY_CODES } from "@krepton/shared";

export const ProductSchema = z.object({
  name: z.string().min(1, "Enter a product name"),
  description: z.string().max(2000).optional(),
  priceMinor: z.coerce.bigint().refine((v) => v > 0n, "Enter a price above zero"),
  currency: z.enum(CURRENCY_CODES),
  imageAssetId: z.string().uuid().optional(),
  availability: z.enum(["available", "unavailable"]).default("available"),
  stock: z.number().int().min(0).nullable().optional(),
  state: z.enum(["draft", "published"]).default("draft"),
});
export type ProductInput = z.infer<typeof ProductSchema>;
