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
  costMinor: z.union([z.null(), z.coerce.bigint().refine((v) => v >= 0n, "Cost can't be negative")]).optional(),
  variants: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        optionName: z.string().min(1).max(40),
        name: z.string().min(1).max(60),
        stock: z.number().int().min(0).nullable().optional(),
        priceDeltaMinor: z.coerce.bigint().optional(),
      }),
    )
    .max(50)
    .optional(),
  imageAssetIds: z.array(z.string().uuid()).max(10).optional(),
  collectionIds: z.array(z.string().uuid()).max(50).optional(),
});
export type ProductInput = z.infer<typeof ProductSchema>;
