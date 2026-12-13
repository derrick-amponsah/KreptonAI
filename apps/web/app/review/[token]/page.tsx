"use client";
import { use, useEffect, useState } from "react";
import { DeviceToggle, SitePreview, type Device, type PreviewPage } from "../../sites/_shared/SitePreview";
import styles from "./review.module.css";

type State = { kind: "loading" } | { kind: "ok"; pages: PreviewPage[] } | { kind: "gone" } | { kind: "error" };

/** Public, read-only view of a shared draft. No sign-in, no sidebar. */
export default function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [device, setDevice] = useState<Device>("phone");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    fetch(`/api/review/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404 || res.status === 400 || res.status === 401 || res.status === 403) return setState({ kind: "gone" });
        if (!res.ok) return setState({ kind: "error" });
        const body = (await res.json()) as { pages?: PreviewPage[] };
        setState({ kind: "ok", pages: Array.isArray(body.pages) ? body.pages : [] });
      })
      .catch(() => { if (!cancelled) setState({ kind: "error" }); });
    return () => { cancelled = true; };
  }, [token, attempt]);

  return (
    <main className={styles.page}>
      <meta name="robots" content="noindex, nofollow" />
      {state.kind === "ok" && (
        <>
          <div className={styles.banner} role="note">
            <span>Private preview shared with you. Nobody else can see this.</span>
            <DeviceToggle device={device} onChange={setDevice} />
          </div>
          <div className={styles.body}>
            <SitePreview pages={state.pages} name="Draft preview" device={device} />
          </div>
        </>
      )}
      {state.kind === "loading" && (
        <div className={styles.center} aria-busy="true" role="status"><div className="skeleton" style={{ height: 24, width: 220 }} /><div className="skeleton" style={{ height: 160, width: "min(560px, 100%)" }} /></div>
      )}
      {state.kind === "gone" && (
        <div className={`card ${styles.message}`}>
          <h1>This link has expired or been turned off</h1>
          <p className="muted">Review links stop working after 7 days, or when the owner turns them off. Ask them to send you a new one.</p>
        </div>
      )}
      {state.kind === "error" && (
        <div className={`card ${styles.message}`} role="alert">
          <h1>We couldn’t open this preview</h1>
          <p className="muted">Check your connection and try again.</p>
          <div><button type="button" className={styles.retry} onClick={() => setAttempt((a) => a + 1)}>Try again</button></div>
        </div>
      )}
    </main>
  );
}
