"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import { HOSTED_DOMAIN, suggestSubdomain, type Check, type SitePage } from "../../_shared/site";
import styles from "./preview.module.css";

/** Figma screen 5 "Preview and checks" (KRE-PRE-01, PRE-02/03/05, PUB-02). "Publish site" goes to screen 6. */
export default function PreviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  return (
    <AppShell active="Sites" width={1040}>
      <PreviewContent projectId={projectId} />
    </AppShell>
  );
}

const SUBDOMAIN = /^[a-z0-9](?:[a-z0-9-]{1,40}[a-z0-9])$/;

function fixFor(check: Check, projectId: string): { href: string; label: string } | null {
  switch (check.id) {
    case "pages": return { href: `/sites/${projectId}/editor`, label: "Generate draft" };
    case "claims":
    case "placeholders": return { href: `/sites/${projectId}/editor`, label: "Fix now" };
    case "main_action": return { href: `/sites/${projectId}/brief`, label: "Fix now" };
    case "store": return { href: "/settings", label: "Set up" };
    default: return null;
  }
}

function PreviewContent({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { workspace, project, loading } = useWorkspace();
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [pages, setPages] = useState<SitePage[] | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [subdomain, setSubdomain] = useState("");
  const [addressError, setAddressError] = useState<string>();
  const [publishError, setPublishError] = useState<string>();
  const [publishing, setPublishing] = useState(false);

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
      router.push(`/sites/${projectId}/live`);
    } catch (e) {
      setPublishError((e as Error).message);
      void load();
    } finally {
      setPublishing(false);
    }
  }

  const home = pages?.[0];
  const hero = home?.sections.find((s) => s.kind === "hero") ?? home?.sections[0];
  const name = project?.brief?.businessName ?? project?.name ?? "";
  const livePages = pages?.map((p) => p.title) ?? [];

  return (
    <>
      <div className={styles.head}>
        <div>
          <h2>Preview and checks</h2>
          <p className="muted">Make sure everything is right before visitors see it.</p>
        </div>
      </div>

      {loadError && (
        <div className={styles.banner} data-tone="critical" role="alert">
          <span>We couldn’t run the checks. {loadError}</span>
          <div className="spacer" />
          <Button variant="secondary" onClick={() => void load()}>Try again</Button>
        </div>
      )}

      <div className={styles.grid}>
        <section className={styles.phoneWrap} aria-label="Private phone preview">
          <p className={styles.caption}>Private preview · Phone</p>
          <div className={styles.phone}>
            {pages === null ? (
              <>
                <div className="skeleton" style={{ height: 18, width: "60%" }} />
                <div className="skeleton" style={{ height: 72 }} />
                <div className="skeleton" style={{ height: 36 }} />
              </>
            ) : !hero ? (
              <p className={styles.phoneEmpty}>No pages yet. Generate a draft in the editor to see it here.</p>
            ) : (
              <>
                <p className={styles.phoneBrand}>{name}</p>
                {hero.contentJson.heading && <p className={styles.phoneHeading}>{hero.contentJson.heading}</p>}
                {hero.contentJson.body && <p className={styles.phoneBody}>{hero.contentJson.body}</p>}
                {hero.contentJson.cta?.label && <span className={styles.phoneCta}>{hero.contentJson.cta.label}</span>}
                <div className={styles.phoneImage} aria-hidden />
              </>
            )}
          </div>
          {livePages.length > 0 && <p className={styles.caption}>{livePages.length} page{livePages.length === 1 ? "" : "s"}: {livePages.join(", ")}</p>}
        </section>

        <section className={styles.checklist} aria-label="Before you publish" aria-busy={checks === null}>
          {checks === null && !loadError ? (
            <>
              <div className="skeleton" style={{ height: 44 }} />
              {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 40, margin: "14px 0" }} />)}
            </>
          ) : checks && (
            <>
              {blocking.length > 0 ? (
                <div className={styles.banner} data-tone="warning" role="status">
                  <img src="/sites/alert-warning-18.svg" alt="" width={18} height={18} />
                  <span>{blocking.length} item{blocking.length === 1 ? " needs" : "s need"} your attention before you can publish</span>
                </div>
              ) : (
                <div className={styles.banner} data-tone="success" role="status">
                  <img src="/sites/check-circle.svg" alt="" width={22} height={22} />
                  <span>Everything checks out. You can publish.</span>
                </div>
              )}
              <ul className={styles.checks}>
                {checks.map((c) => {
                  const fix = fixFor(c, projectId);
                  return (
                    <li key={c.id} className={styles.check}>
                      <span className={styles.checkIcon} aria-hidden>
                        {c.status === "passed" ? <img src="/sites/check-circle.svg" alt="" width={22} height={22} />
                          : c.status === "needs_attention" ? <img src="/sites/alert-warning-22.svg" alt="" width={22} height={22} />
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
            </>
          )}
        </section>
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
          <span className={styles.note}>
            <img src="/sites/info.svg" alt="" width={16} height={16} />
            If publishing fails, your previous version stays live.
          </span>
          <div className="spacer" />
          <Link href={`/sites/${projectId}/editor`} className={styles.secondaryBtn}>Back to editor</Link>
          <Button onClick={() => void publish()} disabled={publishing || checks === null || blocking.length > 0} aria-describedby={blocking.length ? "publish-blocked" : undefined}>
            {publishing ? "Publishing…" : isLive ? "Publish changes" : "Publish site"}
          </Button>
        </div>
        {blocking.length > 0 && <p id="publish-blocked" className={styles.blocked}>Fix the items above to publish.</p>}
      </section>
    </>
  );
}
