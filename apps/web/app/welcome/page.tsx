"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { ProgressBar } from "@/components/ProgressBar";
import { api, ApiError } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import styles from "./welcome.module.css";

type SiteType = "landing" | "website" | "store";

const OPTIONS: { type: SiteType; title: string; detail: string; icon: string }[] = [
  { type: "landing", title: "Landing page", detail: "One page with one clear action, like “Send an enquiry”.", icon: "/onboarding/landing.svg" },
  { type: "website", title: "Website", detail: "A few pages with a menu: about, services, contact.", icon: "/onboarding/website.svg" },
  { type: "store", title: "Site with a store", detail: "Pages plus products, checkout and mobile money.", icon: "/onboarding/store.svg" },
];

const HINTS = [
  "Not sure? Start with a landing page. You can add pages or a store at any time.",
  "Use the name customers know you by. You can change it later.",
  "Krepton only uses what you write. It never invents facts about your business.",
];

function greeting(h = new Date().getHours()) {
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** Figma screen 1 "Welcome question" (KRE-SET-01), shown over Home right after sign-up. */
export default function WelcomePage() {
  return (
    <AppShell active="Home">
      <WelcomeContent />
    </AppShell>
  );
}

function WelcomeContent() {
  const router = useRouter();
  const { user, loading } = useWorkspace();
  const uid = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [type, setType] = useState<SiteType>("landing");
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { dialogRef.current?.focus(); }, []);

  const skip = () => router.push("/");

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const project = await api<{ id: string }>("/projects", { method: "POST", body: JSON.stringify({ name: name.trim(), type }) });
      localStorage.setItem("krepton.project", project.id);
      // Pre-fill the brief with the answers; the owner can change them on the next screen.
      await api(`/projects/${project.id}/brief`, {
        method: "PUT",
        body: JSON.stringify({ businessName: name.trim(), purpose: purpose.trim() || undefined, mainAction: type === "store" ? "buy" : "whatsapp" }),
      }).catch(() => undefined);
      router.push(`/sites/${project.id}/brief`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "We couldn’t create your site. Check your connection and try again.");
      setBusy(false);
    }
  }

  function next() {
    if (step === 1 && !name.trim()) {
      setNameError("Enter your business name to continue");
      return;
    }
    if (step < 2) setStep(step + 1);
    else void finish();
  }

  // Escape closes; Tab stays inside the dialog while it is open.
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && !busy) { e.preventDefault(); skip(); return; }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const items = dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]):not([tabindex='-1'])");
    if (!items.length) return;
    const first = items[0]!, last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  const firstName = user?.name.trim().split(/\s+/)[0];

  return (
    <>
      <h1 aria-hidden>{loading ? "\u00a0" : `${greeting()}${firstName ? `, ${firstName}` : ""}`}</h1>
      <div className={styles.scrim}>
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} aria-describedby={`${uid}-intro`}
          className={`${styles.dialog} rise`} onKeyDown={onKeyDown}>
          <div className={styles.top}>
            <span className={styles.count} aria-live="polite">Question {step + 1} of 3</span>
            <button type="button" className={styles.close} aria-label="Close and skip for now" onClick={skip} disabled={busy}>
              <img src="/onboarding/x.svg" width={18} height={18} alt="" />
            </button>
          </div>
          <ProgressBar value={(step + 1) / 3} />
          <h2 id={`${uid}-title`} className={styles.title}>Welcome to Krepton AI</h2>
          <p id={`${uid}-intro`} className={styles.intro}>
            Three quick questions and we’ll set up the right tools for you. It takes about two minutes, and you can change your answers later.
          </p>

          <form className={styles.fieldset} onSubmit={(e) => { e.preventDefault(); next(); }} id={`${uid}-form`}>
            {step === 0 && (
              <fieldset className={styles.fieldset}>
                <legend className={styles.question}>What do you want to launch first?</legend>
                <div className={styles.options} style={{ marginTop: 20 }}>
                  {OPTIONS.map((o) => {
                    const on = type === o.type;
                    return (
                      <label key={o.type} className={`${styles.option} ${on ? styles.selected : ""}`}>
                        <input className={styles.radio} type="radio" name="type" value={o.type} checked={on} onChange={() => setType(o.type)} />
                        <span className={styles.optionHead}>
                          <img src={o.icon} width={24} height={24} alt="" />
                          {on && <span className={styles.tick} aria-hidden><img src="/onboarding/check-white.svg" width={14} height={14} alt="" /></span>}
                        </span>
                        <span className={styles.optionTitle}>{o.title}</span>
                        <span className={styles.optionDetail}>{o.detail}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {step === 1 && (
              <div className={styles.field}>
                <label htmlFor={`${uid}-name`} className={styles.question}>What’s your business called?</label>
                <input id={`${uid}-name`} className={styles.input} value={name} autoFocus autoComplete="organization" maxLength={80}
                  placeholder="For example, Ama’s Kitchen" aria-invalid={!!nameError} aria-describedby={nameError ? `${uid}-name-err` : undefined}
                  onChange={(e) => { setName(e.target.value); setNameError(null); }} />
                {nameError && <span id={`${uid}-name-err`} className={styles.fieldError}>{nameError}</span>}
              </div>
            )}

            {step === 2 && (
              <div className={styles.field}>
                <label htmlFor={`${uid}-purpose`} className={styles.question}>What do you do, in a few words?</label>
                <input id={`${uid}-purpose`} className={styles.input} value={purpose} autoFocus maxLength={160}
                  placeholder="For example, home-made Ghanaian meals" aria-describedby={`${uid}-purpose-help`} onChange={(e) => setPurpose(e.target.value)} />
                <span id={`${uid}-purpose-help`} className={styles.fieldHelp}>Optional. We use this for your first headline.</span>
              </div>
            )}
          </form>

          <p className={styles.hint}>
            <img src="/onboarding/lightbulb-small.svg" width={16} height={16} alt="" />
            {HINTS[step]}
          </p>

          {error && <p className={styles.error} role="alert">{error}</p>}

          <div className={styles.footer}>
            <Button variant="plain" onClick={skip} disabled={busy}>Skip for now</Button>
            <div className={styles.push}>
              <Button variant="secondary" onClick={() => setStep(step - 1)} disabled={step === 0 || busy}
                title={step === 0 ? "This is the first question" : undefined}>Back</Button>
              <Button type="submit" form={`${uid}-form`} disabled={busy} aria-busy={busy}>
                {busy ? "Setting up…" : "Continue"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
