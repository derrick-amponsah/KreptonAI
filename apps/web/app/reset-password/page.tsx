"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthScreen, PasswordField, authStyles as s } from "@/components/auth/AuthScreen";
import { api } from "@/lib/api";

/** Opened from the reset email: sets a new password and signs out every other device. */
export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => setToken(new URLSearchParams(window.location.search).get("token") ?? ""), []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password.length < 10) return setError("Use at least 10 characters.");
    if (password !== f.get("confirm")) return setError("The two passwords don’t match.");
    setBusy(true);
    setError(undefined);
    try {
      await api("/auth/password-reset/confirm", { method: "POST", workspaceId: "", body: JSON.stringify({ token, password }) });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen mode="account">
      <div className={s.heading}>
        <h1 className={s.title}>Choose a new password</h1>
        <p className={s.subtitle}>Use at least 10 characters. You’ll be signed out on your other devices.</p>
      </div>
      {token === "" && <p className={s.error} role="alert">This link is missing its code. Open the link from your email again, or <Link href="/forgot-password" style={{ color: "#D2F18A" }}>ask for a new one</Link>.</p>}
      {done ? (
        <>
          <p className={s.notice} role="status">Your password has been changed.</p>
          <Link href="/sign-in" className={s.primary} style={{ display: "grid", placeItems: "center", textDecoration: "none" }}>Sign in</Link>
        </>
      ) : token ? (
        <form onSubmit={submit} style={{ display: "contents" }}>
          <PasswordField label="New password" name="password" placeholder="New password (10+ characters)" autoComplete="new-password" minLength={10} required />
          <PasswordField label="Confirm new password" name="confirm" placeholder="Type it again" autoComplete="new-password" minLength={10} required />
          {error && <p className={s.error} role="alert">{error}{error.includes("expired") && <> <Link href="/forgot-password" style={{ color: "#D2F18A" }}>Send a new link</Link></>}</p>}
          <button type="submit" className={s.primary} disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
        </form>
      ) : null}
      <p className={s.legal}><Link href="/sign-in">Back to sign in</Link></p>
    </AuthScreen>
  );
}
