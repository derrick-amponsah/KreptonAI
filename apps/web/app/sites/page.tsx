"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { api } from "@/lib/api";
import { useWorkspace, type ProjectSummary } from "@/lib/workspace";
import { siteHost, siteUrl, type PublishStatus } from "./_shared/site";
import styles from "./sites.module.css";

const TYPE_LABEL: Record<ProjectSummary["type"], string> = { landing: "Landing page", website: "Website", store: "Online store" };

/** All sites in the workspace, as a card grid. */
export default function SitesPage() {
  return (
    <AppShell active="Sites" width={1100}>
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
  // Last published time per site, from the existing status endpoint (latestRelease.releasedAt).
  const [published, setPublished] = useState<Record<string, string | null>>({});

  useEffect(() => {
    if (loading || !workspace) return;
    let cancelled = false;
    projects.forEach((p) => {
      api<PublishStatus>(`/projects/${p.id}/publishing`)
        .then((s) => { if (!cancelled) setPublished((m) => ({ ...m, [p.id]: s.latestRelease && s.latestRelease.state === "live" ? s.latestRelease.releasedAt : null })); })
        .catch(() => { if (!cancelled) setPublished((m) => ({ ...m, [p.id]: null })); });
    });
    return () => { cancelled = true; };
  }, [loading, workspace, projects]);

  return (
    <>
      <div className={styles.head}>
        <div>
          <p className="eyebrow">{workspace?.name ?? "Your workspace"}</p>
          <h1>Sites</h1>
          <p className="muted">Everything you’ve built here. Edits stay private until you publish.</p>
        </div>
        <div className="spacer" />
        <Link href="/welcome" className={styles.linkBtn} data-variant="primary">New site</Link>
      </div>

      {loading ? (
        <ul className={styles.grid} aria-busy="true" aria-label="Loading sites">
          {[0, 1, 2].map((i) => (
            <li key={i} className={`card ${styles.site}`}>
              <div className="skeleton" style={{ height: 40, width: "60%" }} />
              <div className="skeleton" style={{ height: 16, width: "80%" }} />
              <div className="skeleton" style={{ height: 36 }} />
            </li>
          ))}
        </ul>
      ) : projects.length === 0 ? (
        <div className={`card ${styles.empty}`}>
          <span className={styles.emptyIcon} aria-hidden><img src="/icons/sites-active.svg" alt="" width={18} height={18} /></span>
          <h2>No sites yet</h2>
          <p className="muted">Answer a few questions and AI drafts your first site from facts you give it. Nothing goes live until you publish.</p>
          <Link href="/welcome" className={styles.linkBtn} data-variant="primary">Create your first site</Link>
        </div>
      ) : (
        <ul className={styles.grid} aria-label="Your sites">
          {projects.map((p) => {
            const s = statusOf(p);
            const live = p.status === "live" && p.address?.visibility === "public" && !!p.address.subdomain;
            const at = published[p.id];
            return (
              <li key={p.id} className={`card ${styles.site}`}>
                <div className={styles.top}>
                  <span className={styles.avatar} aria-hidden>{p.name.slice(0, 1).toUpperCase()}</span>
                  <div className={styles.titles}>
                    <Link href={`/sites/${p.id}/editor`} className={styles.name}>{p.name}</Link>
                    <span className={styles.sub}>{TYPE_LABEL[p.type]}</span>
                  </div>
                  <Badge tone={s.tone}>{s.label}</Badge>
                </div>
                <div className={styles.meta}>
                  <p className={styles.addr}>{p.address?.subdomain ? siteHost(p.address.subdomain) : "No address yet"}</p>
                  <p className={styles.sub}>
                    {at ? `Last published ${new Date(at).toLocaleDateString("en-GB", { dateStyle: "medium" })}` : published[p.id] === undefined ? " " : "Not published yet"}
                  </p>
                  {p.hasUnpublished && p.status === "live" && <div className={styles.badges}><Badge tone="warning">Unpublished changes</Badge></div>}
                </div>
                <div className={styles.actions}>
                  <Link href={`/sites/${p.id}/editor`} className={styles.linkBtn} data-variant="primary">Design<span className={styles.srOnly}> {p.name}</span></Link>
                  <Link href={`/sites/${p.id}/domain`} className={styles.linkBtn} data-variant="secondary">Domain &amp; publishing<span className={styles.srOnly}> for {p.name}</span></Link>
                  {p.type === "store" && p.address?.subdomain && (
                    <Link href={`/shop/${encodeURIComponent(p.address.subdomain)}`} className={styles.plainBtn}>Open store<span className={styles.srOnly}> {p.name}</span></Link>
                  )}
                  {live && p.type !== "store" && (
                    <a href={siteUrl(p.address!.subdomain)} target="_blank" rel="noopener noreferrer" className={styles.plainBtn}>
                      Open site<span className={styles.srOnly}> {p.name} (opens in a new tab)</span>
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
