"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthField, AuthScreen, PasswordField, SocialButtons, authStyles as s } from "@/components/auth/AuthScreen";
import { api } from "@/lib/api";

/** Figma screen "0b Sign in". Signing in leads to screen 2 "Home with setup guide". */
export default function SignInPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(undefined);
    setBusy(true);
    try {
      const r = await api<{ workspaces: { id: string; name: string }[] }>("/auth/sign-in", {
        method: "POST",
        workspaceId: "",
        body: JSON.stringify({ email: f.get("email"), password: f.get("password"), rememberMe: f.get("remember") === "on" }),
      });
      localStorage.setItem("krepton.workspace", r.workspaces[0]?.id ?? "");
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthScreen mode="sign-in">
      <div className={s.heading}>
        <h1 className={s.title}>Welcome back</h1>
        <p className={s.subtitle}>Sign in to manage your sites, enquiries and orders.</p>
      </div>
      <form onSubmit={submit} style={{ display: "contents" }}>
        <AuthField label="Email" name="email" type="email" placeholder="Enter your email" autoComplete="email" icon="/auth/icon-mail.svg" required invalid={!!error} />
        <PasswordField label="Password" name="password" placeholder="Enter your password" autoComplete="current-password" required invalid={!!error} />
        <div className={s.options}>
          <label className={s.check}>
            <input type="checkbox" name="remember" defaultChecked />
            <span className={s.checkBox}><img alt="" src="/auth/icon-check.svg" width={14} height={14} /></span>
            Keep me signed in
          </label>
          <Link href="/forgot-password" className={s.linkBtn} style={{ textDecoration: "none" }}>Forgot password?</Link>
        </div>
        {error && <p className={s.error} role="alert">{error}</p>}
        <button type="submit" className={s.primary} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <SocialButtons verb="in" onUnavailable={setNotice} />
      {notice && <p className={s.notice} role="status">{notice}</p>}
      <p className={s.legal}>New to Krepton AI? <Link href="/sign-up">Create an account</Link></p>
    </AuthScreen>
  );
}
