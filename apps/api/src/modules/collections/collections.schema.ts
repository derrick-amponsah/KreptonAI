import { z } from "zod";

export const CollectionSchema = z.object({ name: z.string().trim().min(1, "Enter a collection name").max(40, "Use 40 characters or fewer") });
export type CollectionInput = z.infer<typeof CollectionSchema>;
