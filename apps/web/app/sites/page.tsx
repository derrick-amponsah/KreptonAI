"use client";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { useWorkspace, type ProjectSummary } from "@/lib/workspace";
import { siteHost, siteUrl } from "./_shared/site";
import styles from "./sites.module.css";

const TYPE_LABEL: Record<ProjectSummary["type"], string> = { landing: "Landing page", website: "Website", store: "Online store" };

/** All sites in the workspace (KRE-MGT-01). Not a Figma frame; follows the design language of screens 5 to 7. */
export default function SitesPage() {
  return (
    <AppShell active="Sites">
      <SitesContent />
    </AppShell>
  );
}

function statusOf(p: ProjectSummary): { tone: "success" | "warning" | "info" | "critical" | "neutral"; label: string } {
  if (p.address?.publishState === "propagating") return { tone: "info", label: "Publishing" };
  if (p.address?.publishState === "failed") return { tone: "critical", label: "Publish failed" };
  if (p.status === "live") return { tone: "success", label: "Live" };
  if (p.status === "offline") return { tone: "neutral", label: "Offline" };
  return { tone: "info", label: "Draft" };
}

function SitesContent() {
  const { projects, loading, workspace } = useWorkspace();

  return (
    <>
      <div className={styles.head}>
        <div>
          <h2>Sites</h2>
          <p className="muted">Everything you’ve built in {workspace?.name ?? "this workspace"}. Edits stay private until you publish.</p>
        </div>
        <div className="spacer" />
        {projects.length > 0 && <Link href="/welcome" className={styles.linkBtn} data-variant="primary">New site</Link>}
      </div>

      {loading ? (
        <div className={`card ${styles.list}`} aria-busy="true" aria-label="Loading sites">
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.row}>
              <div className="skeleton" style={{ width: 40, height: 40, borderRadius: 10 }} />
              <div style={{ flex: 1, display: "grid", gap: 6 }}>
                <div className="skeleton" style={{ height: 16, width: "40%" }} />
                <div className="skeleton" style={{ height: 12, width: "25%" }} />
              </div>
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className={`card ${styles.empty}`}>
          <span className={styles.emptyIcon} aria-hidden><img src="/icons/sites-active.svg" alt="" width={18} height={18} /></span>
          <h3>No sites yet</h3>
          <p className="muted">Answer a few questions and AI drafts your first site from facts you give it. Nothing goes live until you publish.</p>
          <Link href="/welcome" className={styles.linkBtn} data-variant="primary">Create your first site</Link>
        </div>
      ) : (
        <ul className={`card ${styles.list}`} aria-label="Your sites">
          {projects.map((p) => {
            const s = statusOf(p);
            const live = p.status === "live" && p.address?.visibility === "public" && !!p.address.subdomain;
            return (
              <li key={p.id} className={styles.row}>
                <span className={styles.avatar} aria-hidden>{p.name.slice(0, 1).toUpperCase()}</span>
                <div className={styles.info}>
                  <div className={styles.nameRow}>
                    <Link href={`/sites/${p.id}/editor`} className={styles.name}>{p.name}</Link>
                    <Badge tone={s.tone}>{s.label}</Badge>
                    {p.hasUnpublished && p.status === "live" && <Badge tone="warning">Unpublished changes</Badge>}
                  </div>
                  <p className={styles.meta}>
                    {TYPE_LABEL[p.type]} · {p.address?.subdomain ? siteHost(p.address.subdomain) : "No address yet"}
                  </p>
                </div>
                <div className={styles.actions}>
                  {live && (
                    <a href={siteUrl(p.address!.subdomain)} target="_blank" rel="noopener noreferrer" className={styles.plainBtn}>
                      Open site<span className={styles.srOnly}> {p.name} (opens in a new tab)</span>
                    </a>
                  )}
                  <Link href={`/sites/${p.id}/brief`} className={styles.plainBtn}>Brief<span className={styles.srOnly}> for {p.name}</span></Link>
                  <Link href={`/sites/${p.id}/preview`} className={styles.linkBtn} data-variant="secondary">Preview<span className={styles.srOnly}> {p.name}</span></Link>
                  <Link href={`/sites/${p.id}/editor`} className={styles.linkBtn} data-variant="primary">Edit<span className={styles.srOnly}> {p.name}</span></Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
