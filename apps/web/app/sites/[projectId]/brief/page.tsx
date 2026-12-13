"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { api, ApiError } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import { ACTION_LABELS, previewHeadline, type MainAction } from "./headline";
import styles from "./brief.module.css";

/** Figma screen 3 "Business brief" (KRE-BRF-01): only owner-supplied facts, with missing ones flagged. */
export default function BriefPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  return (
    <AppShell active="Sites" width={1040}>
      <BriefContent projectId={projectId} />
    </AppShell>
  );
}

type Contact = { phone?: string; whatsapp?: string; email?: string; address?: string };
type Facts = { prices?: string[]; hours?: string; testimonials?: string[] };
type BriefRow = { businessName: string; audience: string | null; purpose: string | null; mainAction: MainAction; contactJson: Contact; factsJson: Facts; tone: string | null; logoAssetId: string | null };
type Missing = { field: string; reason: string };
type Form = { businessName: string; purpose: string; audience: string; mainAction: MainAction; contact: Required<Contact>; hours: string; tone: string };

const STEPS = ["Basics", "Customers", "Contact", "Look and feel"] as const;
const TONES = ["Warm and friendly", "Professional", "Fun and bold", "Calm and simple"];
const WHY = [
  "Your business name and what you do become your site’s title and headline. Krepton won’t add anything you didn’t write.",
  "Your customers and main action shape the first draft: the headline, the button and what goes first on the page.",
  "Contact details power your buttons and contact page. Anything you leave blank is flagged in the draft instead of guessed.",
  "Tone shapes the words Krepton writes, from the headline to the button labels.",
];
const ACTION_FIELD: Record<MainAction, { key: keyof Contact; label: string; type: string; inputMode?: "tel" | "email"; helper: string } | null> = {
  whatsapp: { key: "whatsapp", label: "Main WhatsApp number", type: "tel", inputMode: "tel", helper: "Customers tap the button to message you here. We check this number is a real WhatsApp number before the button appears on your site." },
  call: { key: "phone", label: "Phone number", type: "tel", inputMode: "tel", helper: "Customers tap the button to call you" },
  enquiry: { key: "email", label: "Email for enquiries", type: "email", inputMode: "email", helper: "New enquiries are sent here and to Messages" },
  buy: null,
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const blank = (s: string) => s.trim() || undefined;

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: number } | { kind: "error"; message: string } | { kind: "blocked"; message: string };

function BriefContent({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { project, refresh } = useWorkspace();
  const [form, setForm] = useState<Form | null>(null);
  const [facts, setFacts] = useState<Facts>({});
  const [logoAssetId, setLogoAssetId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Missing[]>([]);
  const [step, setStep] = useState(0);
  const [nameError, setNameError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [leaving, setLeaving] = useState(false);
  const [, tick] = useState(0);
  const dirty = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const r = await api<{ brief: BriefRow | null; missing: Missing[] }>(`/projects/${projectId}/brief`);
      const b = r.brief;
      const c = b?.contactJson ?? {};
      setForm({
        businessName: b?.businessName ?? "",
        purpose: b?.purpose ?? "",
        audience: b?.audience ?? "",
        mainAction: b?.mainAction ?? "whatsapp",
        contact: { phone: c.phone ?? "", whatsapp: c.whatsapp ?? "", email: c.email ?? "", address: c.address ?? "" },
        hours: b?.factsJson?.hours ?? "",
        tone: b?.tone ?? "",
      });
      setFacts(b?.factsJson ?? {});
      setLogoAssetId(b?.logoAssetId ?? null);
      setMissing(r.missing);
    } catch (e) {
      setLoadError(e instanceof ApiError && e.status === 403 ? "You don’t have access to this site’s brief." : e instanceof ApiError && e.status === 404 ? "We couldn’t find this site." : "We couldn’t load your brief. Check your connection and try again.");
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  // A brand-new brief starts with the project's name.
  useEffect(() => {
    if (form && !form.businessName && project?.id === projectId && project.name) { dirty.current = true; setForm({ ...form, businessName: project.name }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, form === null]);

  const emailInvalid = !!form?.contact.email.trim() && !EMAIL_RE.test(form.contact.email.trim());

  const persist = useCallback(async (f: Form): Promise<boolean> => {
    if (!f.businessName.trim()) { setSave({ kind: "blocked", message: "Add your business name to save" }); return false; }
    setSave({ kind: "saving" });
    dirty.current = false;
    const email = f.contact.email.trim();
    try {
      const r = await api<{ missing: Missing[] }>(`/projects/${projectId}/brief`, {
        method: "PUT",
        body: JSON.stringify({
          businessName: f.businessName.trim(),
          purpose: blank(f.purpose),
          audience: blank(f.audience),
          mainAction: f.mainAction,
          contact: { phone: blank(f.contact.phone), whatsapp: blank(f.contact.whatsapp), email: email && EMAIL_RE.test(email) ? email : undefined, address: blank(f.contact.address) },
          facts: { prices: facts.prices ?? [], testimonials: facts.testimonials ?? [], hours: blank(f.hours) },
          tone: blank(f.tone),
          logoAssetId: logoAssetId ?? undefined,
        }),
      });
      setMissing(r.missing);
      setSave({ kind: "saved", at: Date.now() });
      return true;
    } catch (e) {
      dirty.current = true;
      setSave({ kind: "error", message: e instanceof ApiError && e.status === 403 ? "You can view this brief but not edit it" : "Couldn’t save your changes" });
      return false;
    }
  }, [projectId, facts, logoAssetId]);

  // Autosave shortly after the owner stops typing.
  useEffect(() => {
    if (!form) return;
    if (firstRender.current) { firstRender.current = false; return; }
    if (!dirty.current) return;
    const t = setTimeout(() => void persist(form), 800);
    return () => clearTimeout(t);
  }, [form, persist]);

  // Keep "Saved 2 min ago" honest.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => { if (form) headingRef.current?.focus(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [step]);

  const update = (patch: Partial<Form>) => { dirty.current = true; setForm((f) => (f ? { ...f, ...patch } : f)); };
  const updateContact = (patch: Partial<Contact>) => { dirty.current = true; setForm((f) => (f ? { ...f, contact: { ...f.contact, ...patch } } : f)); };

  if (loadError) {
    return (
      <div className={styles.alert} role="alert">
        <p>{loadError}</p>
        <p style={{ marginTop: 8 }}><button type="button" className={styles.retry} onClick={() => void load()}>Try again</button> or <Link href="/">go to Home</Link>.</p>
      </div>
    );
  }
  if (!form) {
    return (
      <div className="stack" role="status" aria-label="Loading your brief">
        <div className="skeleton" style={{ height: 20, width: 220 }} />
        <div className="skeleton" style={{ height: 64, width: 520, maxWidth: "100%" }} />
        <div className="skeleton" style={{ height: 420 }} />
      </div>
    );
  }

  const err = (field: string) => missing.find((m) => m.field === field)?.reason;
  const projectName = (project?.id === projectId ? project.name : null) ?? (form.businessName || "Your site");

  function canLeaveBasics() {
    if (form!.businessName.trim()) return true;
    setStep(0);
    setNameError("Enter your business name to continue");
    return false;
  }

  function goTo(i: number) {
    if (i > 0 && !canLeaveBasics()) return;
    setStep(i);
  }

  async function onContinue() {
    if (!canLeaveBasics()) return;
    if (step === 2 && emailInvalid) return;
    if (step < STEPS.length - 1) {
      if (dirty.current) void persist(form!);
      setStep(step + 1);
      return;
    }
    setLeaving(true);
    const ok = await persist(form!);
    if (!ok) { setLeaving(false); return; }
    await refresh();
    router.push("/");
  }

  const action = ACTION_FIELD[form.mainAction];
  const headline = previewHeadline({ businessName: form.businessName, purpose: form.purpose, audience: form.audience, address: form.contact.address });

  return (
    <>
      <nav aria-label="Breadcrumb">
        <ol className={styles.crumbs}>
          <li><Link href="/sites">{projectName}</Link></li>
          <li aria-hidden><img src="/onboarding/breadcrumb-chevron.svg" width={14} height={14} alt="" /></li>
          <li aria-current="page">Business brief</li>
        </ol>
      </nav>

      <header className={styles.header}>
        <p className="eyebrow">Business brief · Step {step + 1} of {STEPS.length}</p>
        <h1>Tell us about your business</h1>
        <p className="muted">Krepton uses only what you write here. It never invents facts about your business.</p>
      </header>

      <ol className={styles.stepper} aria-label="Brief steps">
        {STEPS.map((label, i) => (
          <li key={label} className={styles.stepItem}>
            {i > 0 && <span className={`${styles.line} ${i <= step ? styles.lineOn : ""}`} aria-hidden />}
            <button type="button" className={`${styles.stepBtn} ${i <= step ? styles.reached : ""}`} aria-current={i === step ? "step" : undefined}
              onClick={() => goTo(i)} aria-label={`Step ${i + 1}: ${label}${i < step ? " (done)" : ""}`}>
              <span className={styles.dot} aria-hidden>
                {i < step ? <img src="/onboarding/check-white.svg" width={14} height={14} alt="" /> : i + 1}
              </span>
              <span className={styles.label}>{label}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className={styles.layout}>
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); void onContinue(); }} id="brief-form" noValidate>
          {step === 0 && (
            <>
              <h2 ref={headingRef} tabIndex={-1} className={styles.formTitle}>The basics</h2>
              <Field label="Business name" value={form.businessName} required autoComplete="organization" maxLength={80}
                error={nameError ?? undefined} helper="Shown at the top of every page"
                onChange={(e) => { update({ businessName: e.target.value }); setNameError(null); }} />
              <Field label="What do you do?" value={form.purpose} maxLength={160} helper="Example: “Home-made Ghanaian meals”"
                onChange={(e) => update({ purpose: e.target.value })} />
            </>
          )}

          {step === 1 && (
            <>
              <h2 ref={headingRef} tabIndex={-1} className={styles.formTitle}>Who are your customers?</h2>
              <Field label="Describe them in a sentence" value={form.audience} maxLength={200}
                helper="Example: “Students near campus who want affordable lunch”" onChange={(e) => update({ audience: e.target.value })} />
              <fieldset className={styles.group}>
                <legend className={styles.legend}>What should visitors do first?</legend>
                <div className={styles.chips} role="group">
                  {(Object.keys(ACTION_LABELS) as MainAction[]).map((a) => (
                    <button key={a} type="button" className={styles.chip} aria-pressed={form.mainAction === a} onClick={() => update({ mainAction: a })}>
                      {form.mainAction === a && <img src="/onboarding/check-brand.svg" width={14} height={14} alt="" />}
                      {ACTION_LABELS[a]}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Field label="Where are you based?" value={form.contact.address} autoComplete="street-address" maxLength={160}
                helper="Shown on your contact page and used for delivery areas" onChange={(e) => updateContact({ address: e.target.value })} />
              {action ? (
                <Field label={action.label} type={action.type} inputMode={action.inputMode} value={form.contact[action.key]}
                  autoComplete={action.key === "email" ? "email" : "tel"}
                  error={action.key === "email" && emailInvalid ? "Enter an email like name@example.com" : err(`contact.${action.key}`)}
                  helper={action.helper} onChange={(e) => updateContact({ [action.key]: e.target.value })} />
              ) : (
                <p className={styles.note}>You’ll add products, prices and mobile money in Products once your draft is ready.</p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <h2 ref={headingRef} tabIndex={-1} className={styles.formTitle}>How can customers reach you?</h2>
              <Field label="WhatsApp number" type="tel" inputMode="tel" autoComplete="tel" value={form.contact.whatsapp}
                error={err("contact.whatsapp")} helper="Include the country code, for example +233. We verify this number with WhatsApp before the button appears on your site." onChange={(e) => updateContact({ whatsapp: e.target.value })} />
              <Field label="Phone number" type="tel" inputMode="tel" autoComplete="tel" value={form.contact.phone}
                error={err("contact.phone")} helper="For the “Call us” button and your contact page" onChange={(e) => updateContact({ phone: e.target.value })} />
              <Field label="Email" type="email" inputMode="email" autoComplete="email" value={form.contact.email}
                error={emailInvalid ? "Enter an email like name@example.com" : err("contact.email")} helper="Enquiries are sent here"
                onChange={(e) => updateContact({ email: e.target.value })} />
              <Field label="Opening hours" value={form.hours} maxLength={120} helper="Example: “Mon to Sat, 8am to 6pm”. Leave blank and we’ll flag it in your draft."
                onChange={(e) => update({ hours: e.target.value })} />
            </>
          )}

          {step === 3 && (
            <>
              <h2 ref={headingRef} tabIndex={-1} className={styles.formTitle}>How should your site sound?</h2>
              <fieldset className={styles.group}>
                <legend className={styles.legend}>Pick a tone</legend>
                <div className={styles.chips} role="group">
                  {TONES.map((t) => (
                    <button key={t} type="button" className={styles.chip} aria-pressed={form.tone === t} onClick={() => update({ tone: form.tone === t ? "" : t })}>
                      {form.tone === t && <img src="/onboarding/check-brand.svg" width={14} height={14} alt="" />}
                      {t}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Field label="Or describe it in your own words" value={TONES.includes(form.tone) ? "" : form.tone} maxLength={120}
                helper="Example: “Like chatting with a neighbour”" onChange={(e) => update({ tone: e.target.value })} />
              <p className={styles.note}>You can add your logo, colours and photos in the editor after your first draft.</p>
            </>
          )}
        </form>

        <aside className={styles.why} aria-labelledby="why-title">
          <div className={styles.whyHead}>
            <img src="/onboarding/lightbulb.svg" width={18} height={18} alt="" />
            <h2 id="why-title" className={styles.whyTitle}>Why we ask</h2>
          </div>
          <p className={styles.whyBody}>{WHY[step]}</p>
          <div className={styles.preview} aria-live="polite">
            <span className={styles.previewLabel}>Preview of your headline</span>
            {headline ? <span className={styles.previewHeadline}>{headline}</span> : <span className={styles.previewEmpty}>Fill in the brief to see your headline</span>}
            <span className={styles.previewBtn}>{ACTION_LABELS[form.mainAction]}</span>
          </div>
        </aside>
      </div>

      <div className={styles.footer}>
        <SaveStatus state={save} onRetry={() => void persist(form)} />
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => (step === 0 ? router.push("/") : setStep(step - 1))} disabled={leaving}>Back</Button>
          <Button type="submit" form="brief-form" disabled={leaving} aria-busy={leaving}>
            {leaving ? "Saving…" : step === STEPS.length - 1 ? "Finish brief" : "Continue"}
          </Button>
        </div>
      </div>
    </>
  );
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  let content: ReactNode = null;
  if (state.kind === "saving") content = <span className={styles.status}>Saving…</span>;
  if (state.kind === "saved") {
    const mins = Math.floor((Date.now() - state.at) / 60_000);
    content = (
      <span className={styles.status}>
        <img src="/onboarding/check-success.svg" width={16} height={16} alt="" />
        {mins < 1 ? "Saved just now" : `Saved ${mins} min ago`}
      </span>
    );
  }
  if (state.kind === "blocked") content = <span className={`${styles.status} ${styles.statusError}`}>{state.message}</span>;
  if (state.kind === "error") {
    content = (
      <span className={`${styles.status} ${styles.statusError}`}>
        {state.message}. <button type="button" className={styles.retry} onClick={onRetry}>Try again</button>
      </span>
    );
  }
  if (state.kind === "idle") content = <span className={styles.status}>Changes save automatically</span>;
  return <div role="status" aria-live="polite">{content}</div>;
}
