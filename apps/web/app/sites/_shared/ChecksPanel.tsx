import Link from "next/link";
import { Badge } from "@/components/Badge";
import type { Check } from "./site";
import styles from "./ui.module.css";

export function fixFor(check: Check, projectId: string): { href: string; label: string } | null {
  switch (check.id) {
    case "pages": return { href: `/sites/${projectId}/editor`, label: "Generate draft" };
    case "claims":
    case "placeholders": return { href: `/sites/${projectId}/editor`, label: "Fix now" };
    case "main_action": return { href: `/sites/${projectId}/brief`, label: "Fix now" };
    case "store": return { href: "/settings", label: "Set up" };
    default: return null;
  }
}

/** The pre-publish checks as a list: passed, needs attention (with a link to fix it) or not enabled. */
export function ChecksList({ checks, projectId, compact = false, onlyFailing = false }: { checks: Check[]; projectId: string; compact?: boolean; onlyFailing?: boolean }) {
  const shown = onlyFailing ? checks.filter((c) => c.status === "needs_attention") : checks;
  return (
    <ul className={`${styles.checks} ${compact ? styles.checksCompact : ""}`}>
      {shown.map((c) => {
        const fix = fixFor(c, projectId);
        return (
          <li key={c.id} className={styles.check}>
            <span className={styles.checkIcon} aria-hidden>
              {c.status === "passed" ? <img src="/sites/check-circle.svg" alt="" width={20} height={20} />
                : c.status === "needs_attention" ? <img src="/sites/alert-warning-22.svg" alt="" width={20} height={20} />
                : <img src="/sites/info.svg" alt="" width={16} height={16} />}
            </span>
            <div className={styles.checkText}>
              <p className={styles.checkLabel}>{c.label}</p>
              <p className={styles.checkDetail}>{c.detail}</p>
            </div>
            <div className="spacer" />
            {c.status === "passed" ? <Badge tone="success">Passed</Badge>
              : c.status === "not_enabled" ? <Badge tone="neutral">Not enabled</Badge>
              : fix ? <Link href={fix.href} className={styles.fixBtn} aria-label={`${fix.label}: ${c.label}`}>{fix.label}</Link>
              : <Badge tone="warning">Needs attention</Badge>}
          </li>
        );
      })}
    </ul>
  );
}
