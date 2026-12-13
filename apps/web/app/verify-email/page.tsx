"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthScreen, authStyles as s } from "@/components/auth/AuthScreen";
import { api } from "@/lib/api";

/** Opened from the welcome email: confirms the address (users.email_verified_at). */
export default function VerifyEmailPage() {
  const [state, setState] = useState<"checking" | "done" | "failed">("checking");
  const [error, setError] = useState<string>();

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) { setState("failed"); setError("This link is missing its code. Open the link from your email again."); return; }
    api("/auth/verify-email", { method: "POST", workspaceId: "", body: JSON.stringify({ token }) })
      .then(() => setState("done"))
      .catch((e) => { setState("failed"); setError((e as Error).message); });
  }, []);

  return (
    <AuthScreen mode="account">
      <div className={s.heading}>
        <h1 className={s.title}>{state === "done" ? "Email confirmed" : state === "failed" ? "We couldn’t confirm your email" : "Confirming your email…"}</h1>
        <p className={s.subtitle} aria-live="polite">
          {state === "done" ? "Thanks. We’ll send enquiries and order alerts to this address." : state === "failed" ? error : "This only takes a moment."}
        </p>
      </div>
      {state === "failed" && <p className={s.notice}>Signed in? You can send a new link from Settings.</p>}
      {state !== "checking" && (
        <Link href="/" className={s.primary} style={{ display: "grid", placeItems: "center", textDecoration: "none" }}>Go to Krepton AI</Link>
      )}
    </AuthScreen>
  );
}
