"use client";
import Link from "next/link";
import { useState } from "react";
import { AuthField, AuthScreen, authStyles as s } from "@/components/auth/AuthScreen";
import { api } from "@/lib/api";

/** "Forgot password?" from screen 0b: emails a single-use reset link (table verification_tokens). */
export default function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string>();
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const r = await api<{ message: string }>("/auth/password-reset", { method: "POST", workspaceId: "", body: JSON.stringify({ email: new FormData(e.currentTarget).get("email") }) });
      setSent(r.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen mode="account">
      <div className={s.heading}>
        <h1 className={s.title}>Reset your password</h1>
        <p className={s.subtitle}>Enter the email you sign in with and we’ll send you a link to choose a new password.</p>
      </div>
      {sent ? (
        <p className={s.notice} role="status">{sent} Check your inbox and spam folder. The link works for 1 hour.</p>
      ) : (
        <form onSubmit={submit} style={{ display: "contents" }}>
          <AuthField label="Email" name="email" type="email" placeholder="Enter your email" autoComplete="email" icon="/auth/icon-mail.svg" required />
          {error && <p className={s.error} role="alert">{error}</p>}
          <button type="submit" className={s.primary} disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
      <p className={s.legal}>Remembered it? <Link href="/sign-in">Back to sign in</Link></p>
    </AuthScreen>
  );
}
