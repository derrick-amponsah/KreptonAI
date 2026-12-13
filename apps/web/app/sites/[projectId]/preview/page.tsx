"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import { ChecksList } from "../../_shared/ChecksPanel";
import { CopyButton } from "../../_shared/CopyButton";
import { DeviceToggle, SitePreview, type Device } from "../../_shared/SitePreview";
import { HOSTED_DOMAIN, suggestSubdomain, type Check, type SitePage } from "../../_shared/site";
import shared from "../../_shared/ui.module.css";
import styles from "./preview.module.css";

/** Preview and checks: private preview (phone or desktop), reviewer link, pre-publish checks, publish. */
export default function PreviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  return (
    <AppShell active="Design" width={1100}>
      <PreviewContent projectId={projectId} />
    </AppShell>
  );
}

const SUBDOMAIN = /^[a-z0-9](?:[a-z0-9-]{1,40}[a-z0-9])$/;
type ReviewLink = { linkId: string; url: string; createdAt: string; expiresInDays: number };

function PreviewContent({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { workspace, project, loading } = useWorkspace();
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [pages, setPages] = useState<SitePage[] | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [device, setDevice] = useState<Device>("phone");
  const [subdomain, setSubdomain] = useState("");
  const [addressError, setAddressError] = useState<string>();
  const [publishError, setPublishError] = useState<string>();
  const [publishing, setPublishing] = useState(false);
  const [links, setLinks] = useState<ReviewLink[]>([]);
  const [linkError, setLinkError] = useState<string>();
  const [linkBusy, setLinkBusy] = useState(false);

  const storeKey = `krepton.reviewLinks.${projectId}`;
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(storeKey) ?? "[]") as ReviewLink[];
      const now = Date.now();
      setLinks(raw.filter((l) => new Date(l.createdAt).getTime() + l.expiresInDays * 86400000 > now));
    } catch { setLinks([]); }
  }, [storeKey]);
  const saveLinks = (next: ReviewLink[]) => {
    setLinks(next);
    try { localStorage.setItem(storeKey, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const load = useCallback(async () => {
    setLoadError(undefined);
    try {
      const [c, p] = await Promise.all([
        api<Check[]>(`/projects/${projectId}/checks`),
        api<SitePage[]>(`/projects/${projectId}/pages`),
      ]);
      setChecks(c);
      setPages(p);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [projectId]);

  useEffect(() => { if (!loading && workspace) void load(); }, [loading, workspace, load]);

  // Prefill the address: the one already reserved, else one suggested from the business name.
  useEffect(() => {
    if (!project || subdomain) return;
    setSubdomain(project.address?.subdomain ?? suggestSubdomain(project.brief?.businessName ?? project.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  const blocking = checks?.filter((c) => c.blocking && c.status !== "passed") ?? [];
  const reserved = project?.address?.subdomain;
  const isLive = project?.status === "live";

  async function publish() {
    setAddressError(undefined);
    setPublishError(undefined);
    if (!SUBDOMAIN.test(subdomain)) return setAddressError("Use 3 to 42 lowercase letters, numbers or dashes. Start and end with a letter or number.");
    setPublishing(true);
    try {
      if (subdomain !== reserved) {
        try {
          await api(`/projects/${projectId}/publishing/address`, { method: "PUT", body: JSON.stringify({ subdomain }) });
        } catch (e) {
          setAddressError((e as Error).message);
          return;
        }
      }
      await api(`/projects/${projectId}/publishing`, { method: "POST" });
      router.push(`/sites/${projectId}/domain`);
    } catch (e) {
      setPublishError((e as Error).message);
      void load();
    } finally {
      setPublishing(false);
    }
  }

  async function createLink() {
    setLinkError(undefined);
    setLinkBusy(true);
    try {
      const r = await api<{ url: string; expiresInDays: number; linkId: string }>(`/projects/${projectId}/preview-links`, { method: "POST" });
      saveLinks([{ ...r, createdAt: new Date().toISOString() }, ...links]);
    } catch (e) {
      setLinkError((e as Error).message);
    } finally {
      setLinkBusy(false);
    }
  }

  async function revoke(id: string) {
    setLinkError(undefined);
    try {
      await api(`/projects/${projectId}/preview-links/${id}`, { method: "DELETE" });
      saveLinks(links.filter((l) => l.linkId !== id));
    } catch (e) {
      setLinkError((e as Error).message);
    }
  }

  const name = project?.brief?.businessName ?? project?.name ?? "";

  return (
    <>
      <div className={styles.head}>
        <div>
          <p className="eyebrow">Design</p>
          <h1>Preview and checks</h1>
          <p className="muted">Make sure everything is right before visitors see it.</p>
        </div>
        <div className="spacer" />
        <DeviceToggle device={device} onChange={setDevice} />
      </div>

      {loadError && (
        <div className={styles.banner} data-tone="critical" role="alert">
          <span>We couldn’t run the checks. {loadError}</span>
          <div className="spacer" />
          <Button variant="secondary" onClick={() => void load()}>Try again</Button>
        </div>
      )}

      <div className={styles.grid}>
        <section className={styles.col} aria-label={`Private ${device} preview`}>
          <p className={styles.caption}>Private preview · {device === "phone" ? "Phone (390px)" : "Desktop"}. Only people signed in to your workspace see this.</p>
          {pages === null ? (
            <div className="card" aria-busy="true"><div className="skeleton" style={{ height: 18, width: "60%" }} /><div className="skeleton" style={{ height: 72, marginTop: 12 }} /><div className="skeleton" style={{ height: 36, marginTop: 12 }} /></div>
          ) : (
            <SitePreview pages={pages} name={name} device={device} />
          )}
        </section>

        <div className={styles.col}>
          <section className={`card ${styles.card}`} aria-labelledby="checks-title" aria-busy={checks === null}>
            <div className={styles.cardHead}><h3 id="checks-title">Before you publish</h3></div>
            {checks === null && !loadError ? (
              <>
                <div className="skeleton" style={{ height: 44 }} />
                {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 32 }} />)}
              </>
            ) : checks && (
              <>
                {blocking.length > 0 ? (
                  <div className={styles.state} data-tone="warning" role="status">{blocking.length} item{blocking.length === 1 ? " needs" : "s need"} your attention before you can publish</div>
                ) : (
                  <div className={styles.state} data-tone="success" role="status">Everything checks out. You can publish.</div>
                )}
                <ChecksList checks={checks} projectId={projectId} />
              </>
            )}
          </section>

          <section className={`card ${styles.card}`} aria-labelledby="review-title">
            <div className={styles.cardHead}><h3 id="review-title">Private review link</h3></div>
            <p className="muted">Share your draft with someone who doesn’t have an account. They can look but not change anything. The link works for 7 days and you can turn it off at any time.</p>
            <div>
              <Button variant="secondary" onClick={() => void createLink()} disabled={linkBusy}>{linkBusy ? "Creating…" : "Create review link"}</Button>
            </div>
            {linkError && <p className={styles.error} role="alert">{linkError}</p>}
            {links.length > 0 ? (
              <ul className={styles.links} aria-label="Review links">
                {links.map((l) => (
                  <li key={l.linkId} className={styles.link}>
                    <span className={styles.linkUrl}>{l.url}</span>
                    <CopyButton value={l.url} label="Copy" ariaLabel="Copy review link" />
                    <button type="button" className={styles.plainBtn} onClick={() => void revoke(l.linkId)}>Revoke<span className={shared.srOnly}> this link</span></button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.caption}>No active links from this browser.</p>
            )}
          </section>
        </div>
      </div>

      <section className={`card ${styles.publish}`} aria-label="Publish">
        <div className={styles.field}>
          <label htmlFor="subdomain" className={styles.fieldLabel}>{reserved ? "Your address" : "Your free address"}</label>
          <div className={styles.inputWrap} data-invalid={!!addressError || undefined}>
            <input
              id="subdomain"
              value={subdomain}
              onChange={(e) => { setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); setAddressError(undefined); }}
              aria-invalid={!!addressError}
              aria-describedby="subdomain-help"
              autoComplete="off"
              spellCheck={false}
              maxLength={42}
              size={Math.max(subdomain.length, 6)}
              disabled={isLive && !!reserved}
            />
            <span className={styles.suffix}>.{HOSTED_DOMAIN}</span>
          </div>
          <p id="subdomain-help" className={styles.helper} data-error={!!addressError || undefined} role={addressError ? "alert" : undefined}>
            {addressError ?? (reserved && reserved === subdomain
              ? (isLive ? "This is your live address. You can connect your own domain later." : "Reserved for you. You can connect your own domain later.")
              : "We’ll reserve it when you publish. You can connect your own domain later.")}
          </p>
        </div>
        {publishError && <p className={styles.publishError} role="alert">{publishError}</p>}
        <div className={styles.actions}>
          <span className={styles.note}>If publishing fails, your previous version stays live.</span>
          <div className="spacer" />
          <Link href={`/sites/${projectId}/editor`} className={shared.linkBtn} data-variant="secondary">Back to editor</Link>
          <Link href={`/sites/${projectId}/domain`} className={shared.linkBtn} data-variant="secondary">Domain &amp; publishing</Link>
          <Button onClick={() => void publish()} disabled={publishing || checks === null || blocking.length > 0} aria-describedby={blocking.length ? "publish-blocked" : undefined}>
            {publishing ? "Publishing…" : isLive ? "Publish changes" : "Publish site"}
          </Button>
        </div>
        {blocking.length > 0 && <p id="publish-blocked" className={styles.blocked}>Fix the items above to publish.</p>}
      </section>
    </>
  );
}
