import { z } from "zod";

// Only the fields a reply needs (privacy, PRD section 8). "website" is a honeypot for spam.
export const EnquirySchema = z.object({
  name: z.string().min(1, "Enter your name").max(120),
  contact: z.string().min(5, "Enter a phone number or email").max(160),
  message: z.string().min(1, "Enter a message").max(2000),
  website: z.string().max(0).optional(),
  dedupeKey: z.string().uuid().optional(), // set by the edge buffer so a replay is stored once
});
export type EnquiryInput = z.infer<typeof EnquirySchema>;

export const ReplySchema = z.object({
  body: z.string().trim().min(1, "Write a message").max(4000),
  channel: z.enum(["email", "whatsapp", "note"]),
});
export type ReplyInput = z.infer<typeof ReplySchema>;
