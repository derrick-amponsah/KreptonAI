"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthField, AuthScreen, PasswordField, SocialButtons, authStyles as s } from "@/components/auth/AuthScreen";
import { api } from "@/lib/api";

/** Figma screen "0a Sign up". Creating an account leads to screen 1 "Welcome question". */
export default function SignUpPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password.length < 10) return setPasswordError("Use at least 10 characters.");
    setPasswordError(undefined);
    setError(undefined);
    setBusy(true);
    const phone = String(f.get("phone") ?? "").trim();
    try {
      const r = await api<{ workspaceId: string }>("/auth/sign-up", {
        method: "POST",
        workspaceId: "",
        body: JSON.stringify({
          firstName: f.get("firstName"),
          lastName: f.get("lastName"),
          email: f.get("email"),
          phoneCountryCode: "+233",
          phoneNumber: phone || undefined,
          password,
          acceptTerms: true, // the screen says creating an account accepts the Terms and Privacy Policy
        }),
      });
      localStorage.setItem("krepton.workspace", r.workspaceId);
      router.push("/welcome");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthScreen mode="sign-up">
      <div className={s.heading}>
        <h1 className={s.title}>Create an account</h1>
        <p className={s.subtitle}>Start building your site in minutes. No card needed.</p>
      </div>
      <form onSubmit={submit} style={{ display: "contents" }} noValidate={false}>
        <div className={s.names}>
          <AuthField label="First name" name="firstName" placeholder="First name" autoComplete="given-name" required />
          <AuthField label="Last name" name="lastName" placeholder="Last name" autoComplete="family-name" required />
        </div>
        <AuthField label="Email" name="email" type="email" placeholder="Enter your email" autoComplete="email" icon="/auth/icon-mail.svg" required />
        <AuthField
          label="Phone number" name="phone" type="tel" placeholder="024 555 0123" autoComplete="tel-national" inputMode="tel" pattern="[0-9 ]{9,12}"
          leading={
            <span className={s.country} aria-label="Ghana, +233">
              <img alt="" src="/auth/ghana-flag.svg" width={28} height={20} />
              +233
              <img alt="" src="/auth/icon-chev.svg" width={16} height={16} />
              <span className={s.divider} />
            </span>
          }
        />
        <PasswordField label="Password" name="password" placeholder="Create a password (10+ characters)" autoComplete="new-password" minLength={10} required invalid={!!passwordError} />
        {passwordError && <p className={s.fieldError} role="alert">{passwordError}</p>}
        {error && <p className={s.error} role="alert">{error}{error.includes("Sign in") && <> <Link href="/sign-in" style={{ color: "#efe2ec" }}>Go to sign in</Link></>}</p>}
        <button type="submit" className={s.primary} disabled={busy}>{busy ? "Creating your account…" : "Create an account"}</button>
      </form>
      <SocialButtons verb="up" onUnavailable={setNotice} />
      {notice && <p className={s.notice} role="status">{notice}</p>}
      <p className={s.legal}>
        By creating an account, you agree to our <strong>Terms of Service</strong> and <strong>Privacy Policy</strong>.
      </p>
    </AuthScreen>
  );
}
