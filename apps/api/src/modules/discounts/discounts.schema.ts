import { z } from "zod";

const Base = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/, "Use 3 to 20 capital letters, numbers or dashes"),
  kind: z.enum(["percent", "fixed"]),
  percentBp: z.number().int().min(1).max(10000).optional(),
  amountMinor: z.coerce.bigint().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
});

export const CreateDiscountSchema = Base.superRefine((v, c) => {
  if (v.kind === "percent" && v.percentBp === undefined) c.addIssue({ code: "custom", path: ["percentBp"], message: "Enter a percentage" });
  if (v.kind === "fixed" && (v.amountMinor === undefined || v.amountMinor <= 0n)) c.addIssue({ code: "custom", path: ["amountMinor"], message: "Enter an amount above zero" });
});
export type CreateDiscountInput = z.infer<typeof CreateDiscountSchema>;

export const UpdateDiscountSchema = z.object({
  active: z.boolean().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
});
export type UpdateDiscountInput = z.infer<typeof UpdateDiscountSchema>;
