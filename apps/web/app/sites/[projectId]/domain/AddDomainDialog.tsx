"use client";
import { useState } from "react";
import { Dialog } from "@/app/_commerce/Dialog";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { CopyButton } from "../../_shared/CopyButton";
import { DOMAIN_BADGE, recordsFor, type DomainRow } from "./types";
import styles from "./domain.module.css";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Add a domain: type the address, then see the DNS record to add and check it. Also used to re-open the steps for a pending domain. */
export function AddDomainDialog({ projectId, domains, domainId, onClose, onChanged }: {
  projectId: string;
  domains: DomainRow[];
  domainId?: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [createdId, setCreatedId] = useState<string | undefined>(domainId);
  const [fresh, setFresh] = useState<DomainRow>();
  const [hostname, setHostname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [checkedMsg, setCheckedMsg] = useState<string>();

  const domain = domains.find((d) => d.id === createdId) ?? (fresh && fresh.id === createdId ? fresh : undefined);

  async function add() {
    setError(undefined);
    const host = hostname.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(host)) return setError("Enter a domain like www.example.com.");
    setBusy(true);
    try {
      const res = await api<{ domain: DomainRow }>(`/projects/${projectId}/domains`, { method: "POST", body: JSON.stringify({ hostname: host }) });
      setFresh(res.domain);
      setCreatedId(res.domain.id);
      await onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function recheck() {
    if (!domain) return;
    setError(undefined);
    setCheckedMsg(undefined);
    setBusy(true);
    try {
      await api(`/projects/${projectId}/domains/${domain.id}/recheck`, { method: "POST" });
      await wait(2500);
      await onChanged();
      setCheckedMsg("We checked just now. If it still says Pending, the record hasn't spread yet. Try again later.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!domain) {
    return (
      <Dialog
        title="Add a domain"
        description="Use a domain you already own, like www.yourshop.com."
        onClose={onClose}
        footer={<>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void add()} disabled={busy || !hostname.trim()}>{busy ? "Adding…" : "Continue"}</Button>
        </>}
      >
        <form onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <label className={styles.field}>
            Your domain
            <input value={hostname} onChange={(e) => { setHostname(e.target.value); setError(undefined); }} placeholder="www.yourshop.com" autoComplete="off" spellCheck={false} autoFocus aria-invalid={!!error} />
          </label>
        </form>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <p className={styles.note}>Your Krepton address keeps working while you set this up.</p>
      </Dialog>
    );
  }

  const badge = DOMAIN_BADGE[domain.state];
  return (
    <Dialog
      title={`Connect ${domain.hostname}`}
      description="Add this record where you bought your domain. It proves the domain is yours."
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Done for now</Button>
        <Button onClick={() => void recheck()} disabled={busy || domain.state === "active"}>{busy ? "Checking…" : "Check now"}</Button>
      </>}
    >
      <div className={styles.row}>
        <span className={styles.statusLine}>Status</span>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>
      <div className={styles.dns}>
        {recordsFor(domain).map((r, i) => (
          <div key={i} className={styles.recordBox}>
            <div className={styles.dnsRow}>
              <span className={styles.dnsLabel}>Type</span>
              <span className={styles.mono}>{r.type}</span>
              <CopyButton value={r.type} ariaLabel="Copy record type" />
            </div>
            <div className={styles.dnsRow}>
              <span className={styles.dnsLabel}>Name</span>
              <span className={styles.mono}>{r.name}</span>
              <CopyButton value={r.name} ariaLabel="Copy record name" />
            </div>
            <div className={styles.dnsRow}>
              <span className={styles.dnsLabel}>Value</span>
              <span className={styles.mono}>{r.value}</span>
              <CopyButton value={r.value} ariaLabel="Copy record value" />
            </div>
          </div>
        ))}
      </div>
      <p className={styles.note}>It may take up to 24 hours to show up. Your Krepton address keeps working in the meantime.</p>
      {checkedMsg && <p className={styles.help} role="status">{checkedMsg}</p>}
      {domain.state === "active" && <p className={styles.help} data-tone="ok" role="status">Connected. Visitors can use this domain now.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </Dialog>
  );
}
