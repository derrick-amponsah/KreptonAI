"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { Badge } from "./Badge";
import btn from "./Button.module.css";
import { ProgressBar } from "./ProgressBar";
import styles from "./SetupGuide.module.css";

export interface SetupStep {
  id: string;
  label: string;
  description?: string;
  done: boolean;
  /** Where the step is done. Finished steps link here too, so owners can revisit them. */
  href?: string;
  action?: { label: string; href: string };
  secondaryAction?: { label: string; href: string };
}

/** Figma "Setup guide": only the first unfinished step is expanded, so there's one clear next action. */
export function SetupGuide({ steps, id }: { steps: SetupStep[]; id?: string }) {
  const done = steps.filter((s) => s.done).length;
  const current = steps.find((s) => !s.done)?.id;
  const [open, setOpen] = useState(true);
  const uid = useId();
  return (
    <section id={id} className={`${styles.guide} rise`} aria-labelledby={`${uid}-title`}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <h2 id={`${uid}-title`} className={styles.title}>Setup guide</h2>
          <Badge tone="info">{`${done} of ${steps.length} done`}</Badge>
          <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={`${uid}-list`}
            aria-label={open ? "Collapse setup guide" : "Expand setup guide"} onClick={() => setOpen(!open)}>
            <img src="/onboarding/chevron-down.svg" width={20} height={20} alt="" />
          </button>
        </div>
        <p className={styles.intro}>
          Follow these steps to publish your site and take your first enquiry. You can leave and come back any time; your progress is saved.
        </p>
        <ProgressBar value={steps.length ? done / steps.length : 0} />
      </div>
      {open && (
        <ol id={`${uid}-list`} className={styles.list}>
          {steps.map((s) => {
            const isCurrent = s.id === current;
            return (
              <li key={s.id} className={`${styles.step} ${isCurrent ? styles.current : ""} ${s.done ? styles.done : ""}`} aria-current={isCurrent ? "step" : undefined}>
                <img className={styles.icon} src={s.done ? "/onboarding/check-circle.svg" : "/onboarding/circle.svg"} width={22} height={22} alt="" />
                <div className={styles.content}>
                  {s.href && !isCurrent ? (
                    <Link href={s.href} className={styles.label}>{s.label}</Link>
                  ) : (
                    <span className={styles.label}>{s.label}</span>
                  )}
                  <span className={styles.srOnly}>{s.done ? "Done" : isCurrent ? "Next step" : "Not started"}</span>
                  {isCurrent && s.description && <p className={styles.desc}>{s.description}</p>}
                  {isCurrent && (s.action || s.secondaryAction) && (
                    <div className={styles.actions}>
                      {s.action && <Link href={s.action.href} className={`${btn.btn} ${btn.primary} ${styles.link}`}>{s.action.label}</Link>}
                      {s.secondaryAction && <Link href={s.secondaryAction.href} className={`${btn.btn} ${btn.plain} ${styles.link}`}>{s.secondaryAction.label}</Link>}
                    </div>
                  )}
                </div>
                {isCurrent && (
                  <div className={styles.art} aria-hidden>
                    <img src="/onboarding/sparkles-large.svg" width={44} height={44} alt="" />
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
