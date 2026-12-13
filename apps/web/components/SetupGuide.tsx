"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import btn from "./Button.module.css";
import styles from "./SetupGuide.module.css";

export interface SetupStep {
  id: string;
  label: string;
  description?: string;
  done: boolean;
  /** Where the step is done. */
  href?: string;
  action?: { label: string; href: string };
  secondaryAction?: { label: string; href: string };
}

const OPEN_KEY = "krepton.setupGuide.open";

function Ring({ value }: { value: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <svg className={styles.ring} width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" className={styles.ringTrack} />
      <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" strokeLinecap="round" className={styles.ringFill}
        strokeDasharray={c} strokeDashoffset={c * (1 - value)} transform="rotate(-90 22 22)" />
    </svg>
  );
}

/** Setup guide: an accordion card. The first unfinished step opens by default so there is one clear next action. */
export function SetupGuide({ steps, id }: { steps: SetupStep[]; id?: string }) {
  const done = steps.filter((s) => s.done).length;
  const complete = steps.length > 0 && done === steps.length;
  const current = steps.find((s) => !s.done)?.id;
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState<string | null | undefined>(undefined);
  const uid = useId();

  useEffect(() => {
    try { if (localStorage.getItem(OPEN_KEY) === "0") setOpen(false); } catch { /* storage unavailable */ }
  }, []);
  function toggle() {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem(OPEN_KEY, next ? "1" : "0"); } catch { /* ignore */ }
  }

  const openId = expanded === undefined ? current ?? null : expanded;

  return (
    <section id={id} className={`${styles.guide} rise`} aria-labelledby={`${uid}-title`}>
      <div className={styles.header}>
        <Ring value={steps.length ? done / steps.length : 0} />
        <div className={styles.headText}>
          <p className={styles.eyebrow}>{`Setup guide · ${done} of ${steps.length}`}</p>
          <h2 id={`${uid}-title`} className={styles.title}>{complete ? "You’re all set" : "Your store is nearly complete"}</h2>
        </div>
        <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={`${uid}-list`}
          aria-label={open ? "Collapse setup guide" : "Expand setup guide"} onClick={toggle}>
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" className={open ? styles.chevOpen : undefined}>
            <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {open && (
        <ol id={`${uid}-list`} className={styles.list}>
          {steps.map((s, i) => {
            const isCurrent = s.id === current;
            const isOpen = openId === s.id;
            const state = s.done ? "Done" : isCurrent ? "Next step" : "Not started";
            return (
              <li key={s.id} className={`${styles.step} ${isCurrent ? styles.current : ""} ${s.done ? styles.done : ""}`} aria-current={isCurrent ? "step" : undefined}>
                <button type="button" className={styles.rowBtn} aria-expanded={isOpen} aria-controls={`${uid}-${s.id}`}
                  onClick={() => setExpanded(isOpen ? null : s.id)}>
                  <span className={styles.dot} aria-hidden="true">
                    {s.done ? (
                      <svg width="12" height="12" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    ) : null}
                  </span>
                  <span className={styles.num} aria-hidden="true">{i + 1}</span>
                  <span className={styles.label}>{s.label}</span>
                  <span className={styles.srOnly}>{state}</span>
                  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" className={`${styles.chev} ${isOpen ? styles.chevOpen : ""}`}>
                    <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {isOpen && (
                  <div id={`${uid}-${s.id}`} className={styles.body}>
                    {s.description && <p className={styles.desc}>{s.description}</p>}
                    {(s.action || s.secondaryAction) && (
                      <div className={styles.actions}>
                        {s.action && <Link href={s.action.href} className={`${btn.btn} ${s.done ? btn.secondary : btn.primary} ${styles.link}`}>{s.action.label}</Link>}
                        {s.secondaryAction && <Link href={s.secondaryAction.href} className={`${btn.btn} ${btn.plain} ${styles.link}`}>{s.secondaryAction.label}</Link>}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
