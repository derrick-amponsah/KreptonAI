"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { api } from "@/lib/api";
import { slugify, type SitePage } from "../../_shared/site";
import { IconDown, IconPlus, IconUp } from "./Icons";
import { hiddenOn, kindLabel, type EditorContent, type Notice } from "./kinds";
import styles from "./editor.module.css";

function sectionName(kind: string, c: EditorContent) {
  const own = c.name?.trim();
  const t = c.heading?.trim();
  const base = own || (t ? `${kindLabel(kind)}: ${t}` : kindLabel(kind));
  const hidden = hiddenOn(c);
  return hidden.length ? `${base} (hidden on ${hidden.join(", ")})` : base;
}

export function PagesPanel({ projectId, pages, current, selectedId, onSelectPage, onSelectSection, onChanged, onReorder }: {
  projectId: string;
  pages: SitePage[] | null;
  current?: SitePage;
  selectedId?: string;
  onSelectPage: (id: string) => void;
  onSelectSection: (id: string) => void;
  onChanged: (focusId?: string, notice?: Notice) => Promise<void>;
  onReorder: (id: string, dir: "up" | "down") => void;
}) {
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string>();
  const [removing, setRemoving] = useState<SitePage>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
    if (!title) return setError("Enter a page name.");
    setBusy(true); setError(undefined);
    try {
      const p = await api<{ id: string }>(`/projects/${projectId}/pages`, { method: "POST", body: JSON.stringify({ title, slug: slugify(title) }) });
      setAdding(false);
      await onChanged(p.id, { tone: "success", text: `“${title}” added. It stays a draft until you publish.` });
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function rename(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
    if (!title) return setError("Enter a page name.");
    setBusy(true); setError(undefined);
    try {
      await api(`/projects/${projectId}/pages/${id}`, { method: "PATCH", body: JSON.stringify({ title }) });
      setRenaming(undefined);
      await onChanged(id);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function remove() {
    if (!removing) return;
    setBusy(true); setError(undefined);
    try {
      const r = await api<{ removed: string; brokenLinks: unknown[] }>(`/projects/${projectId}/pages/${removing.id}`, { method: "DELETE" });
      const title = removing.title;
      setRemoving(undefined);
      await onChanged(undefined, r.brokenLinks?.length
        ? { tone: "warning", text: `“${title}” removed. ${r.brokenLinks.length} link(s) on other pages now point nowhere. Update them before you publish.` }
        : { tone: "success", text: `“${title}” removed.` });
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className={styles.panelBody}>
      <section id="pages-panel" aria-labelledby="pages-h">
        <h2 id="pages-h" className={styles.panelTitle}>Pages</h2>
        {pages === null && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 34, margin: "4px 0" }} />)}
        <ul className={styles.pageList}>
          {pages?.map((p, i) => (
            <li key={p.id}>
              {renaming === p.id ? (
                <form onSubmit={(e) => void rename(e, p.id)} className={styles.inlineForm}>
                  <label className={styles.srOnly} htmlFor={`rename-${p.id}`}>New name for {p.title}</label>
                  <input id={`rename-${p.id}`} name="title" defaultValue={p.title} autoFocus className={styles.input} />
                  <div className="row" style={{ gap: 6 }}>
                    <Button type="submit" size="md" disabled={busy}>Save name</Button>
                    <Button type="button" variant="plain" onClick={() => setRenaming(undefined)}>Cancel</Button>
                  </div>
                </form>
              ) : (
                <>
                  <div className={styles.pageRow}>
                    <button type="button" className={styles.pageItem} aria-current={p.id === current?.id ? "page" : undefined} onClick={() => onSelectPage(p.id)}>
                      <span className={styles.ellipsis}>{p.title}</span>
                      {p.sections.some((s) => s.claims.length) && <span className={styles.dot} role="img" aria-label="Has details to check" />}
                    </button>
                    <span className={styles.miniBtns}>
                      <button type="button" className={styles.miniBtn} aria-label={`Move ${p.title} up`} disabled={i === 0} onClick={() => onReorder(p.id, "up")}><IconUp /></button>
                      <button type="button" className={styles.miniBtn} aria-label={`Move ${p.title} down`} disabled={i === pages.length - 1} onClick={() => onReorder(p.id, "down")}><IconDown /></button>
                    </span>
                  </div>
                  {p.id === current?.id && (
                    <div className={styles.pageActions}>
                      <button type="button" className={styles.textBtn} onClick={() => { setRenaming(p.id); setError(undefined); }}>Rename</button>
                      <button type="button" className={styles.textBtn} data-danger onClick={() => setRemoving(p)}>Delete page</button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        {adding ? (
          <form onSubmit={(e) => void add(e)} className={styles.inlineForm}>
            <label htmlFor="new-page" className={styles.smallLabel}>Page name</label>
            <input id="new-page" name="title" placeholder="e.g. About us" autoFocus className={styles.input} />
            <div className="row" style={{ gap: 6 }}>
              <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add page"}</Button>
              <Button type="button" variant="plain" onClick={() => { setAdding(false); setError(undefined); }}>Cancel</Button>
            </div>
          </form>
        ) : (
          pages !== null && <button type="button" className={styles.addPage} onClick={() => setAdding(true)}><IconPlus /> Add page</button>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </section>

      {current && (
        <section aria-labelledby="sections-h">
          <h2 id="sections-h" className={styles.panelTitle}>Sections on {current.title}</h2>
          {current.sections.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>No sections yet.</p>
          ) : (
            <ol className={styles.sectionList}>
              {current.sections.map((s) => (
                <li key={s.id}>
                  <button type="button" className={styles.pageItem} aria-current={s.id === selectedId ? "true" : undefined} onClick={() => onSelectSection(s.id)}>
                    <span className={styles.ellipsis}>{sectionName(s.kind, s.contentJson as EditorContent)}</span>
                    {s.claims.length > 0 && <span className={styles.dot} role="img" aria-label="Has details to check" />}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {removing && (
        <Modal label={`Delete ${removing.title}`} width={440}>
          <h3>Delete “{removing.title}”?</h3>
          <p className="muted">The page and its sections are deleted from your draft. Your live site doesn’t change until you publish.</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button variant="secondary" onClick={() => setRemoving(undefined)} disabled={busy}>Keep page</Button>
            <Button onClick={() => void remove()} disabled={busy} style={{ background: "var(--critical-text)" }}>{busy ? "Deleting…" : "Delete page"}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
