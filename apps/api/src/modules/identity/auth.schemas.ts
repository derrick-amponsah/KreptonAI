import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Enter a valid email");
const password = z.string().min(10, "Use at least 10 characters").max(200);

export const SignUpSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name").max(80),
  lastName: z.string().trim().min(1, "Enter your last name").max(80),
  email,
  phoneCountryCode: z.string().regex(/^\+\d{1,4}$/, "Choose a country code").default("+233"),
  // National number without the leading 0, e.g. 245550123 for 024 555 0123.
  phoneNumber: z.string().transform((v) => v.replace(/\D/g, "").replace(/^0+/, "")).pipe(z.string().regex(/^\d{6,14}$/, "Enter a valid phone number")).optional(),
  password,
  // The sign-up screen states that creating an account accepts the Terms and Privacy Policy.
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "You need to accept the Terms of Service and Privacy Policy." }) }),
  businessName: z.string().trim().min(1).max(120).optional(),
});
export type SignUpInput = z.infer<typeof SignUpSchema>;

export const SignInSchema = z.object({ email, password: z.string().min(1, "Enter your password"), rememberMe: z.boolean().default(false) });
export type SignInInput = z.infer<typeof SignInSchema>;

export const ResetRequestSchema = z.object({ email });
export const ResetConfirmSchema = z.object({ token: z.string().min(20), password });
export const VerifyEmailSchema = z.object({ token: z.string().min(20) });

export const ProfileSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name").max(80),
  lastName: z.string().trim().min(1, "Enter your last name").max(80),
  phoneCountryCode: z.string().regex(/^\+\d{1,4}$/).default("+233"),
  phoneNumber: z.string().transform((v) => v.replace(/\D/g, "").replace(/^0+/, "")).pipe(z.string().regex(/^(\d{6,14})?$/, "Enter a valid phone number")),
});
export type ProfileInput = z.infer<typeof ProfileSchema>;
export const ChangePasswordSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password"), newPassword: password });

/** Versions of the legal documents a new account accepts (table terms_acceptances). */
export const LEGAL_VERSIONS = { terms: "2026-12-08", privacy: "2026-12-08" } as const;
