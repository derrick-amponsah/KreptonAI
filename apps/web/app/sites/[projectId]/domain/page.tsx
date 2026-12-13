"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@/app/_commerce/Dialog";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { ProgressBar } from "@/components/ProgressBar";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import { ChecksList } from "../../_shared/ChecksPanel";
import { CopyButton } from "../../_shared/CopyButton";
import { HOSTED_DOMAIN, siteHost, siteUrl, suggestSubdomain, type Check, type PublishStatus } from "../../_shared/site";
import shared from "../../_shared/ui.module.css";
import { AddDomainDialog } from "./AddDomainDialog";
import { DOMAIN_BADGE, type DomainRow } from "./types";
import styles from "./domain.module.css";

/** Domain & publishing: where the site lives, what's waiting, publish, history and taking the site offline. */
export default function DomainPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  return (
    <AppShell active="Domain" width={1100}>
      <DomainContent projectId={projectId} />
    </AppShell>
  );
}

type Phase = "loading" | "live" | "publishing" | "slow" | "failed" | "unpublished" | "offline" | "error";
type Change = { id: string; area: string; summary: string; beforeText?: string | null; afterText?: string | null; createdAt?: string };
type HistoryRow = { id: string | number; actorId: string; action: string; targetId: string | null; detailJson: { version?: number } | null; createdAt: string };
type Member = { userId: string; firstName: string; lastName: string };

const POLL_MS = 2500;
const MAX_POLLS = 72; // about 3 minutes
const SUBDOMAIN = /^[a-z0-9](?:[a-z0-9-]{1,40}[a-z0-9])$/;

function phaseOf(s: PublishStatus): Phase {
  if (s.address?.visibility === "offline") return "offline";
  if (s.isLive) return "live";
  if (!s.address || !s.latestRelease) return "unpublished";
  if (s.latestRelease.state === "failed" || s.address.publishState === "failed") return "failed";
  if (s.latestRelease.state === "building" || s.address.publishState === "propagating") return "publishing";
  return "unpublished";
}

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

function DomainContent({ projectId }: { projectId: string }) {
  const { workspace, project, loading, refresh } = useWorkspace();
  const [status, setStatus] = useState<PublishStatus>();
  const [phase, setPhase] = useState<Phase>("loading");
  const [polls, setPolls] = useState(0);
  const [pollKey, setPollKey] = useState(0);
  const [statusError, setStatusError] = useState<string>();
  const [justPublished, setJustPublished] = useState(false);
  const [publishError, setPublishError] = useState<string>();
  const [starting, setStarting] = useState(false);

  const [checks, setChecks] = useState<Check[] | null>(null);
  const [changes, setChanges] = useState<Change[] | null | undefined>(undefined); // null: not available yet
  const [domains, setDomains] = useState<DomainRow[] | null>(null);
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [members, setMembers] = useState<Member[]>([]);

  const [addr, setAddr] = useState("");
  const [addrError, setAddrError] = useState<string>();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  const [dialog, setDialog] = useState<{ kind: "domain"; id?: string } | { kind: "restore"; row: HistoryRow } | { kind: "offline" } | null>(null);
  const [restoreUnavailable, setRestoreUnavailable] = useState(false);
  const [restoreError, setRestoreError] = useState<string>();
  const [restoring, setRestoring] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [offlineError, setOfflineError] = useState<string>();
  const [offlineBusy, setOfflineBusy] = useState(false);
  const refreshed = useRef(false);

  const loadStatus = useCallback(async (): Promise<Phase> => {
    try {
      const s = await api<PublishStatus>(`/projects/${projectId}/publishing`);
      setStatus(s);
      setStatusError(undefined);
      return phaseOf(s);
    } catch (e) {
      setStatusError((e as Error).message);
      return "error";
    }
  }, [projectId]);

  const loadDomains = useCallback(async () => {
    try { setDomains(await api<DomainRow[]>(`/projects/${projectId}/domains`)); } catch { setDomains([]); }
  }, [projectId]);

  const loadAside = useCallback(async () => {
    api<Check[]>(`/projects/${projectId}/checks`).then(setChecks).catch(() => setChecks([]));
    // CONTRACT: editor.changes
    api<Change[]>(`/projects/${projectId}/changes`).then((c) => setChanges(Array.isArray(c) ? c : null)).catch(() => setChanges(null));
    api<HistoryRow[]>(`/projects/${projectId}/history`).then((h) => setHistory(Array.isArray(h) ? h : [])).catch(() => setHistory([]));
  }, [projectId]);

  useEffect(() => {
    if (loading || !workspace) return;
    void loadAside();
    void loadDomains();
    api<Member[]>("/workspaces/members").then(setMembers).catch(() => setMembers([]));
  }, [loading, workspace, loadAside, loadDomains]);

  // Poll while the release is building or the edge is propagating.
  useEffect(() => {
    if (loading || !workspace) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let n = 0;
    const tick = async () => {
      const p = await loadStatus();
      if (cancelled) return;
      n += 1;
      setPolls(n);
      if (p === "publishing" && n >= MAX_POLLS) return setPhase("slow");
      setPhase(p);
      if (p === "publishing") timer = setTimeout(() => void tick(), POLL_MS);
    };
    void tick();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [loading, workspace, loadStatus, pollKey]);

  // Once live, refresh the workspace (sidebar, setup guide) and the lists that changed.
  useEffect(() => {
    if (phase !== "live") { refreshed.current = false; return; }
    if (justPublished && !refreshed.current) {
      refreshed.current = true;
      void refresh();
      void loadAside();
    }
  }, [phase, justPublished, refresh, loadAside]);

  const savedSub = status?.address?.subdomain ?? project?.address?.subdomain ?? "";
  useEffect(() => {
    if (!project || addr) return;
    setAddr(savedSub || suggestSubdomain(project.brief?.businessName ?? project.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, savedSub]);

  // Availability check while typing. CONTRACT: publish.address
  useEffect(() => {
    setAvailable(null);
    if (!addr || addr === savedSub || !SUBDOMAIN.test(addr)) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean }>(`/projects/${projectId}/publishing/address-available?subdomain=${encodeURIComponent(addr)}`);
        if (!cancelled && typeof r.available === "boolean") setAvailable(r.available);
      } catch { /* not available yet: we find out when saving */ }
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [addr, savedSub, projectId]);

  const isLive = phase === "live";
  const url = savedSub ? siteUrl(savedSub) : "";
  const name = project?.brief?.businessName ?? project?.name ?? "your business";
  const blocking = checks?.filter((c) => c.blocking && c.status !== "passed") ?? [];
  const passedCount = checks?.filter((c) => c.status === "passed").length ?? 0;
  const attentionCount = checks?.filter((c) => c.status === "needs_attention").length ?? 0;
  const n = changes?.length ?? 0;
  const hasUnpublished = project?.hasUnpublished ?? false;
  const nothingToPublish = isLive && n === 0 && !hasUnpublished && changes !== undefined;
  const everPublished = phase === "live" || phase === "publishing" || phase === "slow" || phase === "failed";
  const addrLocked = isLive;

  const publishLabel = !everPublished ? "Publish site"
    : n > 0 ? `Publish ${n} change${n === 1 ? "" : "s"}`
    : "Publish changes";

  async function saveAddress(): Promise<boolean> {
    setAddrError(undefined);
    if (!SUBDOMAIN.test(addr)) { setAddrError("Use 3 to 42 lowercase letters, numbers or dashes. Start and end with a letter or number."); return false; }
    if (addr === savedSub) return true;
    setSavingAddr(true);
    try {
      await api(`/projects/${projectId}/publishing/address`, { method: "PUT", body: JSON.stringify({ subdomain: addr }) });
      await loadStatus();
      void refresh();
      return true;
    } catch (e) {
      setAddrError((e as Error).message);
      setAvailable(false);
      return false;
    } finally {
      setSavingAddr(false);
    }
  }

  async function publish() {
    setPublishError(undefined);
    setStarting(true);
    try {
      if (!(await saveAddress())) return;
      await api(`/projects/${projectId}/publishing`, { method: "POST" });
      setJustPublished(true);
      setPhase("publishing");
      setPolls(0);
      setPollKey((k) => k + 1);
    } catch (e) {
      setPublishError((e as Error).message);
      void loadAside();
    } finally {
      setStarting(false);
    }
  }

  async function retry() {
    setPublishError(undefined);
    try {
      await api(`/projects/${projectId}/publishing/retry`, { method: "POST" });
      setJustPublished(true);
      setPhase("publishing");
      setPollKey((k) => k + 1);
    } catch (e) { setPublishError((e as Error).message); }
  }

  async function cancel() {
    setPublishError(undefined);
    try {
      await api(`/projects/${projectId}/publishing/cancel`, { method: "POST" });
      setJustPublished(false);
      setPollKey((k) => k + 1);
    } catch (e) { setPublishError((e as Error).message); }
  }

  async function restore(row: HistoryRow) {
    if (!row.targetId) return;
    setRestoreError(undefined);
    setRestoring(true);
    try {
      // CONTRACT: publish.restore
      await api(`/projects/${projectId}/publishing/restore`, { method: "POST", body: JSON.stringify({ releaseId: row.targetId }) });
      setDialog(null);
      setJustPublished(true);
      setPhase("publishing");
      setPollKey((k) => k + 1);
    } catch (e) {
      const code = (e as { status?: number }).status;
      if (code === 404 || (code ?? 0) >= 500) { setRestoreUnavailable(true); setDialog(null); }
      else setRestoreError((e as Error).message);
    } finally {
      setRestoring(false);
    }
  }

  async function takeOffline() {
    setOfflineError(undefined);
    setOfflineBusy(true);
    try {
      await api(`/projects/${projectId}/offline`, { method: "POST", body: JSON.stringify({ confirmSubdomain: confirmText.trim() }) });
      setDialog(null);
      setConfirmText("");
      setJustPublished(false);
      await loadStatus();
      setPollKey((k) => k + 1);
      void refresh();
      void loadAside();
    } catch (e) {
      setOfflineError((e as Error).message);
    } finally {
      setOfflineBusy(false);
    }
  }

  const statusLine: { tone: "success" | "info" | "critical" | "warning" | "none"; text: string } =
    phase === "live" ? { tone: "success", text: "Live · secure connection" }
    : phase === "publishing" || phase === "slow" ? { tone: "info", text: "Publishing…" }
    : phase === "failed" ? { tone: "critical", text: "Publish failed" }
    : phase === "offline" ? { tone: "warning", text: "Offline" }
    : phase === "error" ? { tone: "critical", text: "We couldn’t check your site" }
    : { tone: "none", text: phase === "loading" ? "Checking…" : "Not published yet" };

  const nameOf = (id: string) => {
    const m = members.find((x) => x.userId === id);
    return m ? `${m.firstName} ${m.lastName}`.trim() : "a teammate";
  };
  const releases = (history ?? []).filter((h) => h.action === "site.publish_started" || h.action === "site.restored");
  const addrHelp = addrError ?? (addrLocked ? "Your live address can’t be changed here. Connect your own domain to add another."
    : available === false ? "That address is taken. Try another."
    : available === true ? "That address is free."
    : "Lowercase letters, numbers and dashes. We reserve it when you publish.");
  const addrTone = addrError || available === false ? "error" : available ? "ok" : undefined;

  return (
    <>
      <header className={styles.head}>
        <p className="eyebrow">Where your site lives, and what’s on it</p>
        <h1>Domain &amp; publishing</h1>
      </header>

      <div className={styles.layout}>
        <div className={styles.col}>
          {/* Domain card */}
          <section className={`card ${styles.card}`} aria-labelledby="domain-title">
            <div className={styles.cardHead}>
              <h2 id="domain-title">Your site address</h2>
              <div className="spacer" />
              <span className={styles.statusLine} role="status">
                {statusLine.tone !== "none" && <span className={styles.dot} data-tone={statusLine.tone} aria-hidden />}
                {statusLine.text}
              </span>
            </div>
            {phase === "loading" ? (
              <div className={styles.skel} aria-busy="true" aria-label="Loading"><div className="skeleton" style={{ height: 32, width: "70%" }} /><div className="skeleton" style={{ height: 40 }} /></div>
            ) : (
              <>
                <p className={styles.bigAddress}>{savedSub ? siteHost(savedSub) : addr ? siteHost(addr) : `yourname.${HOSTED_DOMAIN}`}</p>
                {statusError && <p className={styles.error} role="alert">{statusError} <button type="button" className={styles.plainBtn} onClick={() => setPollKey((k) => k + 1)}>Try again</button></p>}
                <div className={styles.row}>
                  {isLive && url && (
                    <a href={url} target="_blank" rel="noopener noreferrer" className={shared.linkBtn} data-variant="secondary">
                      Visit ↗<span className={shared.srOnly}> (opens in a new tab)</span>
                    </a>
                  )}
                  {url && <CopyButton value={url} label="Copy link" ariaLabel="Copy site link" />}
                </div>

                <ul className={styles.list} aria-label="Addresses">
                  <li className={styles.item}>
                    <span className={styles.host}>{savedSub ? siteHost(savedSub) : "No address chosen yet"}</span>
                    <Badge tone="info">Main</Badge>
                  </li>
                  {domains === null ? (
                    <li className={styles.item}><div className="skeleton" style={{ height: 18, width: "50%" }} /></li>
                  ) : domains.map((d) => {
                    const b = DOMAIN_BADGE[d.state] ?? DOMAIN_BADGE.pending;
                    return (
                      <li key={d.id} className={styles.item}>
                        <span className={styles.host}>{d.hostname}</span>
                        <Badge tone={b.tone}>{b.label}</Badge>
                        {d.state !== "active" && (
                          <button type="button" className={styles.plainBtn} onClick={() => setDialog({ kind: "domain", id: d.id })} aria-label={`Set up ${d.hostname}`}>Set up</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div className={styles.row}>
                  <Button variant="secondary" onClick={() => setDialog({ kind: "domain" })}>+ Add a domain</Button>
                  <span className={styles.note}>Your Krepton address always keeps working.</span>
                </div>
              </>
            )}
          </section>

          {/* Address picker */}
          <section className={`card ${styles.card}`} aria-labelledby="address-title">
            <h2 id="address-title" className={styles.cardHead}>Krepton address</h2>
            <div className={styles.addrForm}>
              <div className={styles.inputWrap} data-invalid={addrTone === "error" || undefined}>
                <input
                  value={addr}
                  onChange={(e) => { setAddr(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); setAddrError(undefined); }}
                  aria-label="Your address"
                  aria-describedby="addr-help"
                  aria-invalid={addrTone === "error"}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={42}
                  disabled={addrLocked}
                />
                <span className={styles.suffix}>.{HOSTED_DOMAIN}</span>
              </div>
              <Button variant="secondary" onClick={() => void saveAddress()} disabled={addrLocked || savingAddr || !addr || addr === savedSub || available === false}>
                {savingAddr ? "Saving…" : "Save address"}
              </Button>
            </div>
            <p id="addr-help" className={styles.help} data-tone={addrTone} role={addrError ? "alert" : undefined}>{addrHelp}</p>
          </section>

          {/* Publish */}
          <section className={`card ${styles.card}`} aria-labelledby="publish-title">
            <h2 id="publish-title" className={styles.cardHead}>Publish</h2>
            {phase === "publishing" || phase === "slow" ? (
              <div className={styles.busy} role="status" aria-live="polite">
                <div className={styles.row}><span className={styles.spinner} aria-hidden />Publishing to {savedSub ? siteHost(savedSub) : "your address"}…</div>
                {phase === "publishing"
                  ? <ProgressBar value={Math.min(0.95, 0.15 + polls / 24)} height={6} />
                  : <p className="muted">This is taking longer than usual. Visitors still see your previous version until the new one is confirmed.</p>}
                <div className={styles.row}><Button variant="secondary" onClick={() => void cancel()}>Cancel</Button></div>
              </div>
            ) : phase === "failed" ? (
              <div className={styles.busy}>
                <div className={shared.banner} data-tone="critical" role="alert">Publishing didn’t finish. Nothing changed for visitors: your previous version stays live.</div>
                <div className={styles.row}>
                  <Button onClick={() => void retry()}>Retry</Button>
                  <Button variant="secondary" onClick={() => void cancel()}>Cancel</Button>
                </div>
              </div>
            ) : (
              <>
                {justPublished && isLive && (
                  <div className={shared.banner} data-tone="success" role="status">
                    Live on {savedSub ? siteHost(savedSub) : "your address"}. Published just now. You can go back to an earlier version from the history.
                  </div>
                )}
                {blocking.length > 0 && (
                  <div className={styles.busy}>
                    <div className={shared.banner} data-tone="warning" role="status">
                      {blocking.length} thing{blocking.length === 1 ? " needs" : "s need"} fixing before you can publish.
                    </div>
                    <ChecksList checks={blocking} projectId={projectId} />
                  </div>
                )}
                <div className={styles.publishBtnRow}>
                  <Button
                    onClick={() => void publish()}
                    disabled={starting || checks === null || blocking.length > 0 || nothingToPublish || phase === "loading" || phase === "error"}
                    aria-describedby="publish-note"
                  >
                    {starting ? "Starting…" : publishLabel}
                  </Button>
                  {nothingToPublish && <span className={styles.note}>Nothing new to publish.</span>}
                </div>
                <p id="publish-note" className={styles.note}>Takes a few seconds. Visitors mid-checkout aren’t affected. If it fails, your previous version stays live.</p>
              </>
            )}
            {publishError && <p className={styles.error} role="alert">{publishError}</p>}
          </section>

          {/* History */}
          <section className={`card ${styles.card}`} aria-labelledby="history-title">
            <h2 id="history-title" className={styles.cardHead}>History</h2>
            {history === null ? (
              <div className={styles.skel} aria-busy="true"><div className="skeleton" style={{ height: 36 }} /><div className="skeleton" style={{ height: 36 }} /></div>
            ) : releases.length === 0 ? (
              <p className={styles.empty}>No releases yet. Each time you publish, it shows up here.</p>
            ) : (
              <ol className={styles.timeline}>
                {releases.map((r, i) => (
                  <li key={String(r.id)} className={styles.release} data-current={i === 0 || undefined}>
                    <span className={styles.rdot} aria-hidden />
                    <div className={styles.rbody}>
                      <p className={styles.rtitle}>{r.action === "site.restored" ? "Restored an earlier version" : `Release v${r.detailJson?.version ?? "?"}`}{i === 0 && " · latest"}</p>
                      <p className={styles.sub}>{when(r.createdAt)} · {nameOf(r.actorId)}</p>
                    </div>
                    {i > 0 && r.targetId && (
                      <button
                        type="button"
                        className={styles.plainBtn}
                        disabled={restoreUnavailable}
                        title={restoreUnavailable ? "Coming soon" : undefined}
                        onClick={() => { setRestoreError(undefined); setDialog({ kind: "restore", row: r }); }}
                      >Restore</button>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {restoreUnavailable && <p className={styles.note}>Going back to an earlier version is coming soon.</p>}
          </section>
        </div>

        <div className={styles.col}>
          {/* Changes waiting */}
          <section className={`card ${styles.card}`} aria-labelledby="changes-title">
            <div className={styles.cardHead}>
              <h2 id="changes-title">
                {phase === "unpublished" ? "Ready for your first publish"
                  : changes && n > 0 ? `${n} change${n === 1 ? "" : "s"} waiting`
                  : changes === undefined && phase === "loading" ? "Changes"
                  : changes === null && hasUnpublished ? "You have changes that aren’t live yet"
                  : hasUnpublished ? "You have changes that aren’t live yet"
                  : "Everything is live"}
              </h2>
              <div className="spacer" />
              <Link href={`/sites/${projectId}/editor`} className={shared.linkBtn} data-variant="plain">Open editor</Link>
            </div>
            {changes && n > 0 ? (
              <ul className={styles.changes}>
                {changes.map((c) => (
                  <li key={c.id} className={styles.change}>
                    <span className={styles.tag}>{c.area}</span>
                    <p>{c.summary}</p>
                    {(c.beforeText || c.afterText) && (
                      <p className={styles.diff}>
                        {c.beforeText && <span className={styles.before}>{c.beforeText}</span>}
                        {c.beforeText && c.afterText && <span aria-label="changed to">→</span>}
                        {c.afterText && <span className={styles.after}>{c.afterText}</span>}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>
                {!everPublished ? `Publishing puts ${name} online for the first time.` : hasUnpublished ? "Open the editor to review them before you publish." : "Visitors see your latest version."}
              </p>
            )}
          </section>

          {/* Checks */}
          <section className={`card ${styles.card}`} aria-labelledby="checks-title" aria-busy={checks === null}>
            <div className={styles.cardHead}>
              <h2 id="checks-title">Before you publish</h2>
              <div className="spacer" />
              {checks && checks.length > 0 && (
                <Badge tone={attentionCount > 0 ? "warning" : "success"}>{attentionCount > 0 ? `${attentionCount} need${attentionCount === 1 ? "s" : ""} attention` : `${passedCount} passed`}</Badge>
              )}
            </div>
            {checks === null ? (
              <div className={styles.skel}><div className="skeleton" style={{ height: 28 }} /><div className="skeleton" style={{ height: 28 }} /></div>
            ) : checks.length === 0 ? (
              <p className={styles.empty}>Checks aren’t available right now.</p>
            ) : (
              <ChecksList checks={checks} projectId={projectId} compact />
            )}
            <Link href={`/sites/${projectId}/preview`} className={shared.linkBtn} data-variant="secondary">Preview your site</Link>
          </section>

          {/* Danger zone */}
          {savedSub && phase !== "offline" && (
            <section className={`card ${styles.card} ${styles.danger}`} aria-labelledby="danger-title">
              <h2 id="danger-title" className={styles.cardHead}>Danger zone</h2>
              <p className="muted">Take your site offline. Visitors see nothing at your address. Your pages, products and orders stay safe.</p>
              <button type="button" className={styles.dangerBtn} onClick={() => { setConfirmText(""); setOfflineError(undefined); setDialog({ kind: "offline" }); }}>Take site offline</button>
            </section>
          )}
        </div>
      </div>

      {dialog?.kind === "domain" && (
        <AddDomainDialog projectId={projectId} domains={domains ?? []} domainId={dialog.id} onClose={() => setDialog(null)} onChanged={loadDomains} />
      )}

      {dialog?.kind === "restore" && (
        <Dialog
          title="Go back to this version?"
          description={`${dialog.row.detailJson?.version ? `Release v${dialog.row.detailJson.version}` : "This release"}, published ${when(dialog.row.createdAt)}.`}
          onClose={() => setDialog(null)}
          footer={<>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button onClick={() => void restore(dialog.row)} disabled={restoring}>{restoring ? "Restoring…" : "Restore this version"}</Button>
          </>}
        >
          <p>Visitors will see this version once it’s live. Your later versions stay in the history.</p>
          {restoreError && <p className={styles.error} role="alert">{restoreError}</p>}
        </Dialog>
      )}

      {dialog?.kind === "offline" && (
        <Dialog
          title="Take your site offline?"
          description="Visitors won’t be able to open it until you publish again."
          onClose={() => setDialog(null)}
          footer={<>
            <Button variant="secondary" onClick={() => setDialog(null)}>Keep it live</Button>
            <button type="button" className={styles.dangerBtn} onClick={() => void takeOffline()} disabled={offlineBusy || confirmText.trim() !== savedSub}>
              {offlineBusy ? "Taking offline…" : "Take site offline"}
            </button>
          </>}
        >
          <form onSubmit={(e) => { e.preventDefault(); if (confirmText.trim() === savedSub) void takeOffline(); }}>
            <label className={styles.field}>
              Type <strong>{savedSub}</strong> to confirm
              <input value={confirmText} onChange={(e) => { setConfirmText(e.target.value); setOfflineError(undefined); }} autoComplete="off" spellCheck={false} autoFocus />
            </label>
          </form>
          {offlineError && <p className={styles.error} role="alert">{offlineError}</p>}
        </Dialog>
      )}
    </>
  );
}
