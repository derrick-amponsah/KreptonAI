"use client";
import { useState, type CSSProperties } from "react";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { api } from "@/lib/api";
import { TEMPLATES, themeVars, type SiteTemplate } from "../../_shared/theme";
import styles from "./editor.module.css";

/** A tiny wireframe of the template's home page, drawn from its own theme and section kinds. */
function Thumb({ t }: { t: SiteTemplate }) {
  const home = t.pages[0]!;
  return (
    <div className={styles.tplThumb} style={themeVars(t.theme) as CSSProperties} aria-hidden>
      <div className={styles.tplNav}><i /><b /><b /><b /></div>
      {home.sections.slice(0, 5).map((s, i) => (
        <div key={i} className={styles.tplSec} data-kind={s.kind}><i /><b /></div>
      ))}
    </div>
  );
}

export function TemplateGallery({ projectId, isStore, hasContent, onClose, onApplied }: {
  projectId: string; isStore: boolean; hasContent: boolean; onClose: () => void; onApplied: (name: string) => Promise<void>;
}) {
  const [picked, setPicked] = useState<SiteTemplate>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const list = TEMPLATES.filter((t) => !t.store || isStore);

  async function apply() {
    if (!picked) return;
    setBusy(true); setError(undefined);
    try {
      await api(`/projects/${projectId}/pages/template`, { method: "POST", body: JSON.stringify({ templateId: picked.id, replace: hasContent }) });
      await onApplied(picked.name);
      onClose();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <Modal label="Start from a template" width={860}>
      <h3>Start from a template</h3>
      <p className="muted">Pick a ready-made starting point, then change anything in the editor or with “Rework with AI”. Nothing goes live until you publish.</p>
      <div className={styles.tplGrid} role="radiogroup" aria-label="Templates">
        {list.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={picked?.id === t.id} className={styles.tplCard} onClick={() => setPicked(t)}>
            <Thumb t={t} />
            <strong>{t.name}</strong>
            <span>{t.blurb}</span>
            <em>{t.bestFor}</em>
          </button>
        ))}
      </div>
      {picked && hasContent && <p className={styles.error} role="status">This replaces the pages and design in your draft. Your live site doesn’t change until you publish.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button onClick={() => void apply()} disabled={!picked || busy}>{busy ? "Applying…" : picked ? `Use ${picked.name}` : "Choose a template"}</Button>
      </div>
    </Modal>
  );
}
