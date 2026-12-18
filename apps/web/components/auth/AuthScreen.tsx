"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import s from "./Auth.module.css";

/** Shared frame for Figma screens "0a Sign up" and "0b Sign in": animated sky, logo, tabs and glass card. */
/** mode "account" is for reset / verify pages: same frame, no tab selected. */
export function AuthScreen({ mode, children }: { mode: "sign-up" | "sign-in" | "account"; children: ReactNode }) {
  // The two Figma frames export the sky artwork at slightly different positions.
  const art = mode === "sign-in" ? "/auth/signin-" : "/auth/";
  return (
    <div className={s.screen}>
      <div className={s.sky} aria-hidden />
      <div className={s.glow} aria-hidden><img alt="" src={`${art}indigo-glow.svg`} /></div>
      <div className={`${s.layer} ${s.bandWide}`} aria-hidden><img alt="" src={`${art}aurora-wide.svg`} /></div>
      <div className={`${s.layer} ${s.bandMid}`} aria-hidden><img alt="" src={`${art}aurora-mid.svg`} /></div>
      <div className={`${s.layer} ${s.bandSharp}`} aria-hidden><img alt="" src={`${art}aurora-sharp.svg`} /></div>
      <div className={s.layer} aria-hidden><img alt="" src="/auth/horizon.svg" style={{ inset: 0 }} /></div>

      <Link href="/sign-in" className={s.logo} aria-label="Krepton AI">
        <span className={s.logoMark}><img src="/krepton-mark.svg" alt="" width={20} height={20} /></span>
        <span className={s.logoText}>Krepton AI</span>
      </Link>

      <main className={s.center}>
        <div className={s.card}>
          <div className={s.cardTop}>
            <nav className={s.tabs} aria-label="Account">
              {mode !== "account" && <span className={s.tabIndicator} style={{ left: mode === "sign-up" ? 3 : 153 }} aria-hidden />}
              <Link href="/sign-up" className={s.tab} aria-current={mode === "sign-up" ? "page" : undefined}>Sign up</Link>
              <Link href="/sign-in" className={s.tab} aria-current={mode === "sign-in" ? "page" : undefined}>Sign in</Link>
            </nav>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

/** Text input styled as the Figma "Field/…" layers: leading icon, input, optional trailing control. */
export function AuthField({ icon, label, invalid, trailing, leading, ...input }: React.InputHTMLAttributes<HTMLInputElement> & {
  icon?: string; label: string; invalid?: boolean; trailing?: ReactNode; leading?: ReactNode;
}) {
  return (
    <label className={s.field} data-invalid={invalid ? "true" : undefined}>
      <span className={s.srOnly}>{label}</span>
      {icon && <img alt="" src={icon} width={20} height={20} />}
      {leading}
      <input aria-invalid={invalid || undefined} {...input} />
      {trailing}
      <span className={s.focusGlow} aria-hidden />
    </label>
  );
}

/** Password field with the eye toggle from the design. */
export function PasswordField(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string; invalid?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <AuthField
      {...props}
      icon="/auth/icon-lock.svg"
      type={shown ? "text" : "password"}
      trailing={
        <button type="button" className={s.eye} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} onClick={() => setShown(!shown)}>
          <img alt="" src="/auth/icon-eye.svg" width={20} height={20} />
        </button>
      }
    />
  );
}

/** "Continue with Google / Apple". Social sign-in is not connected yet, so these say so instead of failing. */
export function SocialButtons({ verb, onUnavailable }: { verb: "up" | "in"; onUnavailable: (msg: string) => void }) {
  return (
    <>
      <div className={s.or}>OR SIGN {verb.toUpperCase()} WITH</div>
      <div className={s.socials}>
        {["Google", "Apple"].map((p) => (
          <button key={p} type="button" className={s.social} onClick={() => onUnavailable(`Signing ${verb} with ${p} isn’t available yet. Use your email for now.`)}>
            Continue with {p}
          </button>
        ))}
      </div>
    </>
  );
}

export { s as authStyles };
