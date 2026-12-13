"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { ProgressBar } from "@/components/ProgressBar";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import { siteHost, siteUrl, type PublishStatus } from "../../_shared/site";
import styles from "./live.module.css";

/** Figma screen 6 "Site is live" (KRE-PUB-01, PUB-03). "Live" is shown only once the edge confirms. */
export default function LivePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  return (
    <AppShell active="Sites" width={560}>
      <LiveContent projectId={projectId} />
    </AppShell>
  );
}

type Phase = "loading" | "publishing" | "live" | "failed" | "unpublished" | "slow" | "error";

const POLL_MS = 2500;
const MAX_POLLS = 72; // about 3 minutes

function phaseOf(s: PublishStatus): Phase {
  if (s.isLive) return "live";
  if (!s.address || !s.latestRelease) return "unpublished";
  if (s.latestRelease.state === "failed" || s.address.publishState === "failed") return "failed";
  if (s.latestRelease.state === "building" || s.address.publishState === "propagating") return "publishing";
  return "unpublished";
}

function LiveContent({ projectId }: { projectId: string }) {
  const { workspace, project, loading, refresh } = useWorkspace();
  const [status, setStatus] = useState<PublishStatus>();
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string>();
  const [polls, setPolls] = useState(0);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const refreshed = useRef(false);

  const check = useCallback(async () => {
    try {
      const s = await api<PublishStatus>(`/projects/${projectId}/publishing`);
      setStatus(s);
      setError(undefined);
      return phaseOf(s);
    } catch (e) {
      setError((e as Error).message);
      return "error" as const;
    }
  }, [projectId]);

  // Poll while the release is building or the edge is propagating.
  useEffect(() => {
    if (loading || !workspace) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let n = 0;
    const tick = async () => {
      const p = await check();
      if (cancelled) return;
      n += 1;
      setPolls(n);
      if (p === "publishing" && n >= MAX_POLLS) return setPhase("slow");
      setPhase(p);
      if (p === "publishing") timer = setTimeout(() => void tick(), POLL_MS);
    };
    void tick();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [loading, workspace, check, retrying]);

  // Once live, refresh the workspace so the sidebar setup guide and site status update.
  useEffect(() => {
    if (phase === "live" && !refreshed.current) { refreshed.current = true; void refresh(); }
  }, [phase, refresh]);

  async function retry() {
    setError(undefined);
    try {
      await api(`/projects/${projectId}/publishing/retry`, { method: "POST" });
      setPhase("publishing");
      setRetrying((r) => !r); // restarts polling
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const subdomain = status?.address?.subdomain ?? project?.address?.subdomain;
  const url = subdomain ? siteUrl(subdomain) : "";
  const name = project?.brief?.businessName ?? project?.name ?? "your business";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn’t copy automatically. Select the address and copy it.");
    }
  }

  if (phase === "loading") {
    return (
      <div className={`card ${styles.card}`} aria-busy="true" aria-label="Checking your site">
        <div className="skeleton" style={{ width: 56, height: 56, borderRadius: "50%", justifySelf: "center" }} />
        <div className="skeleton" style={{ height: 28, width: "60%", justifySelf: "center" }} />
        <div className="skeleton" style={{ height: 44 }} />
      </div>
    );
  }

  if (phase === "error" || phase === "unpublished") {
    return (
      <div className={`card ${styles.card}`} role={phase === "error" ? "alert" : undefined}>
        <h2 className={styles.title}>{phase === "error" ? "We couldn’t check your site" : "This site isn’t published yet"}</h2>
        <p className={`muted ${styles.center}`}>
          {phase === "error" ? error : "Run the pre-publish checks and choose your address to put it live."}
        </p>
        <div className={styles.buttons}>
          {phase === "error" && <Button variant="secondary" onClick={() => setRetrying((r) => !r)}>Try again</Button>}
          <Link href={`/sites/${projectId}/preview`} className={styles.linkBtn} data-variant="primary">Go to preview and checks</Link>
        </div>
      </div>
    );
  }

  if (phase === "publishing" || phase === "slow" || phase === "failed") {
    const failed = phase === "failed";
    return (
      <div className={`card ${styles.card}`}>
        <div className={styles.icon} data-tone={failed ? "critical" : phase === "slow" ? "warning" : "info"} aria-hidden>
          {failed || phase === "slow" ? <img src="/sites/alert-warning-22.svg" alt="" width={22} height={22} /> : <span className={styles.spinner} />}
        </div>
        <h2 className={styles.title}>
          {failed ? "Publishing didn’t finish" : phase === "slow" ? "Still putting your site live" : "Putting your site live…"}
        </h2>
        <p className={`muted ${styles.center}`} role="status" aria-live="polite">
          {failed
            ? "Nothing changed for visitors: your previous version stays live. Try again, or go back and check your pages."
            : phase === "slow"
              ? "This is taking longer than usual. Visitors still see your previous version until the new one is confirmed."
              : "We’re building your pages and sending them to our servers. This usually takes under a minute."}
        </p>
        {!failed && phase !== "slow" && <ProgressBar value={Math.min(0.95, 0.15 + polls / 24)} height={6} />}
        {subdomain && <p className={styles.addressMuted}>{siteHost(subdomain)}</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {(failed || phase === "slow") && (
          <div className={styles.buttons}>
            <Link href={`/sites/${projectId}/preview`} className={styles.linkBtn} data-variant="secondary">Back to checks</Link>
            <Button onClick={() => void retry()}>Try again</Button>
          </div>
        )}
      </div>
    );
  }

  // Live
  const shareText = `Visit ${name} online: ${url}`;
  return (
    <>
      <div className={`card ${styles.card} rise`}>
        <div className={styles.icon} data-tone="success" aria-hidden>
          <img src="/sites/check-circle.svg" alt="" width={22} height={22} />
        </div>
        <h2 className={styles.title}>Your site is live</h2>
        <p className={`muted ${styles.center}`}>Anyone with the link can now see it. Share it with your customers to get your first order.</p>

        <div className={styles.address}>
          <span className={styles.liveDot} aria-hidden />
          <a href={url} target="_blank" rel="noopener noreferrer" className={styles.addressLink}>
            {siteHost(subdomain!)}<span className={styles.srOnly}> (opens in a new tab)</span>
          </a>
          <Badge tone="success">Live</Badge>
        </div>

        <div className={styles.share} role="group" aria-label="Share your site">
          <Button variant="secondary" onClick={() => void copy()} aria-live="polite">{copied ? "Link copied" : "Copy link"}</Button>
          <a className={styles.linkBtn} data-variant="secondary" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
            Share on WhatsApp<span className={styles.srOnly}> (opens in a new tab)</span>
          </a>
          <a className={styles.linkBtn} data-variant="secondary" href={url} target="_blank" rel="noopener noreferrer">
            Open site<span className={styles.srOnly}> (opens in a new tab)</span>
          </a>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {status?.latestRelease && (
          <p className={styles.version}>Version {status.latestRelease.version} · published {new Date(status.latestRelease.releasedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</p>
        )}
      </div>

      <section className={`card ${styles.next}`} aria-labelledby="next-steps">
        <h3 id="next-steps">Next steps</h3>
        <ul className={styles.steps}>
          <li className={styles.step}>
            <div>
              <p className={styles.stepTitle}>Next: add your products</p>
              <p className={styles.stepBody}>List what you sell with prices and photos so customers can order.</p>
            </div>
            <Link href="/products" className={styles.linkBtn} data-variant="primary">Add products</Link>
          </li>
          {project?.type === "store" && subdomain && (
            <li className={styles.step}>
              <div>
                <p className={styles.stepTitle}>See your store as a shopper</p>
                <p className={styles.stepBody}>Your products, basket and mobile money checkout.</p>
              </div>
              <Link href={`/shop/${encodeURIComponent(subdomain)}`} className={styles.linkBtn} data-variant="secondary">Open store</Link>
            </li>
          )}
          <li className={styles.step}>
            <div>
              <p className={styles.stepTitle}>Watch for enquiries</p>
              <p className={styles.stepBody}>Messages from your site arrive in your inbox.</p>
            </div>
            <Link href="/inbox" className={styles.linkBtn} data-variant="secondary">Open inbox</Link>
          </li>
          <li className={styles.step}>
            <div>
              <p className={styles.stepTitle}>Keep improving your pages</p>
              <p className={styles.stepBody}>Edits stay private until you publish again.</p>
            </div>
            <Link href={`/sites/${projectId}/editor`} className={styles.linkBtn} data-variant="secondary">Edit site</Link>
          </li>
        </ul>
      </section>
    </>
  );
}
