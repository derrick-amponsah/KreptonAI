"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { CoachMarks, type Tip } from "@/components/CoachMark";
import { Modal } from "@/components/Modal";
import { api } from "@/lib/api";
import { useWorkspace, WorkspaceProvider } from "@/lib/workspace";
import { CLAIM_LABEL, slugify, sleep, type Claim, type Section, type SectionContent, type SitePage, type Suggestion } from "../../_shared/site";
import styles from "./editor.module.css";

const ALL_TIPS: Tip[] = [
  { targetId: "pages-panel", title: "Your pages", body: "Add, rename or remove pages here. Navigation updates when you save." },
  { targetId: "rework-btn", title: "Improve any section with AI", body: "Select a section and choose Rework. You see the suggestion first, and nothing changes until you apply it." },
  { targetId: "flags", title: "Check the flags", body: "Amber flags mark details AI couldn’t confirm, like prices or hours. Fix them before you publish." },
  { targetId: "publish-btn", title: "Publish when ready", body: "Preview on a phone first. Visitors keep seeing the old version until your new one is live." },
];

const QUICK_INSTRUCTIONS = ["Make it shorter", "Make it friendlier", "Make it more formal", "Add more detail"];

/** Figma screen 4 "Editor with walkthrough" (KRE-EDT-01, KRE-GEN-01/02, EDT-03, EDT-06). Full-screen editor layout. */
export default function EditorPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  return (
    <WorkspaceProvider>
      <Editor projectId={projectId} />
    </WorkspaceProvider>
  );
}

function Editor({ projectId }: { projectId: string }) {
  const { workspace, project, loading: wsLoading, refresh } = useWorkspace();
  const [pages, setPages] = useState<SitePage[] | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [pageId, setPageId] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState<{ tone: "success" | "warning" | "critical"; text: string }>();
  const [tips, setTips] = useState<Tip[] | null>(null);

  const load = useCallback(async () => {
    try {
      const p = await api<SitePage[]>(`/projects/${projectId}/pages`);
      setPages(p);
      setLoadError(undefined);
      return p;
    } catch (e) {
      setLoadError((e as Error).message);
      return null;
    }
  }, [projectId]);

  useEffect(() => {
    if (wsLoading || !workspace) return;
    void load().then((p) => {
      if (p?.length) {
        setPageId((cur) => cur ?? p[0]!.id);
        setSelected((cur) => cur ?? p[0]!.sections[0]?.id);
      }
    });
  }, [wsLoading, workspace, load]);

  const page = pages?.find((p) => p.id === pageId) ?? pages?.[0];
  const openClaims = pages?.flatMap((p) => p.sections.flatMap((s) => s.claims)) ?? [];

  // Start the walkthrough once the editor has content, using only steps whose targets are on screen.
  useEffect(() => {
    if (tips || !page || !selected) return;
    const id = requestAnimationFrame(() => setTips(ALL_TIPS.filter((t) => document.getElementById(t.targetId))));
    return () => cancelAnimationFrame(id);
  }, [tips, page, selected]);

  const afterChange = useCallback(async () => {
    await load();
    void refresh();
  }, [load, refresh]);

  const name = project?.brief?.businessName ?? project?.name ?? "Your site";

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link href="/sites" className={styles.exit} aria-label="Exit editor and go back to Sites">
          <span aria-hidden>←</span> Sites
        </Link>
        <span className={styles.divider} aria-hidden />
        <div className={styles.siteName}>
          <strong>{wsLoading ? "Loading…" : name}</strong>
          {project && (
            <Badge tone={project.status === "live" ? "success" : project.status === "offline" ? "neutral" : "info"}>
              {project.status === "live" ? (project.hasUnpublished ? "Live · unpublished changes" : "Live") : project.status === "offline" ? "Offline" : "Draft"}
            </Badge>
          )}
        </div>
        <div className="spacer" />
        {openClaims.length > 0 && (
          <span className={styles.flagCount} role="status">{openClaims.length} flag{openClaims.length === 1 ? "" : "s"} to check</span>
        )}
        <Link href={`/sites/${projectId}/preview`} className={styles.linkBtn} data-variant="secondary">Preview</Link>
        <Link href={`/sites/${projectId}/preview`} className={styles.linkBtn} data-variant="primary" id="publish-btn">Publish</Link>
      </header>

      {notice && (
        <div className={styles.notice} data-tone={notice.tone} role="status">
          {notice.text}
          <button className={styles.noticeClose} onClick={() => setNotice(undefined)} aria-label="Dismiss message">✕</button>
        </div>
      )}

      <div className={styles.body}>
        <PagesPanel
          projectId={projectId}
          pages={pages}
          current={page?.id}
          onSelect={(id) => { setPageId(id); setSelected(pages?.find((p) => p.id === id)?.sections[0]?.id); }}
          onChanged={async (focusId, message) => {
            const p = await load();
            void refresh();
            if (focusId) setPageId(focusId);
            else if (p && !p.some((x) => x.id === pageId)) setPageId(p[0]?.id);
            if (message) setNotice(message);
          }}
        />

        <main className={styles.canvas} aria-busy={pages === null}>
          {loadError ? (
            <div className={`card ${styles.empty}`} role="alert">
              <h3>We couldn’t load your pages</h3>
              <p className="muted">{loadError}</p>
              <Button onClick={() => void load()}>Try again</Button>
            </div>
          ) : pages === null ? (
            <div className={styles.sheet} aria-label="Loading pages">
              {[0, 1, 2].map((i) => (
                <div key={i} className={styles.skeletonSection}>
                  <div className="skeleton" style={{ height: 28, width: "55%" }} />
                  <div className="skeleton" style={{ height: 16, width: "90%" }} />
                  <div className="skeleton" style={{ height: 16, width: "70%" }} />
                </div>
              ))}
            </div>
          ) : pages.length === 0 ? (
            <GenerateDraft projectId={projectId} hasBrief={!!project?.brief} onReady={async () => {
              const p = await load();
              void refresh();
              if (p?.length) { setPageId(p[0]!.id); setSelected(p[0]!.sections[0]?.id); }
            }} />
          ) : page && (
            <article className={styles.sheet} aria-label={`${page.title} page`}>
              {page.sections.length === 0 && (
                <div className={styles.empty}>
                  <h3>This page is empty</h3>
                  <p className="muted">Sections are created when AI drafts your site. Generate a new draft from the brief, or remove this page.</p>
                </div>
              )}
              {page.sections.map((s) => (
                <SectionBlock
                  key={s.id}
                  projectId={projectId}
                  section={s}
                  selected={selected === s.id}
                  flagAnchor={s.id === firstFlagged(page.sections)}
                  onSelect={() => setSelected(s.id)}
                  onChanged={afterChange}
                  onNotice={setNotice}
                />
              ))}
            </article>
          )}
        </main>
      </div>

      {tips && tips.length > 0 && <CoachMarks tips={tips} storageKey="krepton.tips.editor" />}
    </div>
  );
}

const firstFlagged = (sections: Section[]) => sections.find((s) => s.claims.length)?.id;

/* ---------------------------------------------------------------- Pages panel */

function PagesPanel({ projectId, pages, current, onSelect, onChanged }: {
  projectId: string;
  pages: SitePage[] | null;
  current?: string;
  onSelect: (id: string) => void;
  onChanged: (focusId?: string, message?: { tone: "success" | "warning" | "critical"; text: string }) => Promise<void>;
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
    <aside id="pages-panel" className={styles.pagesPanel} aria-label="Pages">
      <p className={styles.panelLabel}>Pages</p>
      {pages === null && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 32, margin: "2px 0" }} />)}
      <ul className={styles.pageList}>
        {pages?.map((p) => (
          <li key={p.id}>
            {renaming === p.id ? (
              <form onSubmit={(e) => void rename(e, p.id)} className={styles.inlineForm}>
                <label className={styles.srOnly} htmlFor={`rename-${p.id}`}>New name for {p.title}</label>
                <input id={`rename-${p.id}`} name="title" defaultValue={p.title} autoFocus className={styles.input} />
                <div className="row" style={{ gap: 6 }}>
                  <Button type="submit" disabled={busy}>Save</Button>
                  <Button type="button" variant="plain" onClick={() => setRenaming(undefined)}>Cancel</Button>
                </div>
              </form>
            ) : (
              <div className={styles.pageRow}>
                <button className={styles.pageItem} aria-current={p.id === current ? "page" : undefined} onClick={() => onSelect(p.id)}>
                  <span className={styles.pageTitle}>{p.title}</span>
                  {p.sections.some((s) => s.claims.length) && <span className={styles.dot} aria-label="Has flags to check" />}
                </button>
                {p.id === current && (
                  <span className={styles.pageActions}>
                    <button className={styles.iconBtn} onClick={() => { setRenaming(p.id); setError(undefined); }} aria-label={`Rename ${p.title}`}>Rename</button>
                    <button className={styles.iconBtn} onClick={() => setRemoving(p)} aria-label={`Remove ${p.title}`}>Remove</button>
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <form onSubmit={(e) => void add(e)} className={styles.inlineForm}>
          <label htmlFor="new-page" className={styles.smallLabel}>Page name</label>
          <input id="new-page" name="title" placeholder="e.g. About us" autoFocus className={styles.input} />
          <div className="row" style={{ gap: 6 }}>
            <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add"}</Button>
            <Button type="button" variant="plain" onClick={() => { setAdding(false); setError(undefined); }}>Cancel</Button>
          </div>
        </form>
      ) : (
        pages !== null && <button className={styles.addPage} onClick={() => setAdding(true)}>+ Add page</button>
      )}
      {error && <p className={styles.error} role="alert">{error}</p>}

      {removing && (
        <Modal label={`Remove ${removing.title}`} width={440}>
          <h3>Remove “{removing.title}”?</h3>
          <p className="muted">The page and its sections are deleted from your draft. Your live site doesn’t change until you publish.</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button variant="secondary" onClick={() => setRemoving(undefined)} disabled={busy}>Keep page</Button>
            <Button onClick={() => void remove()} disabled={busy} style={{ background: "var(--critical-text)" }}>{busy ? "Removing…" : "Remove page"}</Button>
          </div>
        </Modal>
      )}
    </aside>
  );
}

/* ---------------------------------------------------------------- Empty state: generate draft */

function GenerateDraft({ projectId, hasBrief, onReady }: { projectId: string; hasBrief: boolean; onReady: () => Promise<void> }) {
  const [state, setState] = useState<"idle" | "pending" | "slow">("idle");
  const [error, setError] = useState<string>();
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  async function generate() {
    setError(undefined);
    setState("pending");
    try {
      await api(`/projects/${projectId}/ai/draft`, { method: "POST" });
      // The draft is written by a background worker; poll for pages for up to ~2 minutes.
      for (let i = 0; i < 60 && alive.current; i++) {
        await sleep(2000);
        const pages = await api<unknown[]>(`/projects/${projectId}/pages`);
        if (pages.length) return void (await onReady());
        if (i === 15) setState("slow");
      }
      if (alive.current) { setState("idle"); setError("Your draft is taking longer than usual. Leave this page open or come back in a few minutes."); }
    } catch (e) {
      setState("idle");
      setError((e as Error).message);
    }
  }

  return (
    <div className={`card ${styles.empty}`}>
      <span className={styles.emptyIcon} aria-hidden><img src="/icons/sparkles.svg" alt="" width={24} height={24} /></span>
      <h3>Your site has no pages yet</h3>
      <p className="muted">
        AI writes a first draft from your business brief. It uses only facts you gave us and flags anything it couldn’t confirm.
      </p>
      {state === "idle" ? (
        hasBrief ? (
          <Button onClick={() => void generate()}>Generate draft</Button>
        ) : (
          <>
            <p className={styles.error}>Finish your business brief first so AI has facts to work from.</p>
            <Link href={`/sites/${projectId}/brief`} className={styles.linkBtn} data-variant="primary">Open the brief</Link>
          </>
        )
      ) : (
        <div className={styles.pending} role="status" aria-live="polite">
          <span className={styles.spinner} aria-hidden />
          {state === "pending" ? "Writing your pages… this usually takes under a minute." : "Still working. Large sites can take a little longer."}
        </div>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}{" "}
          {/brief/i.test(error) && <Link href={`/sites/${projectId}/brief`}>Open the brief</Link>}
        </p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Section */

function SectionBlock({ projectId, section, selected, flagAnchor, onSelect, onChanged, onNotice }: {
  projectId: string;
  section: Section;
  selected: boolean;
  flagAnchor: boolean;
  onSelect: () => void;
  onChanged: () => Promise<void>;
  onNotice: (n: { tone: "success" | "warning" | "critical"; text: string }) => void;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "rework">("view");
  const [suggestion, setSuggestion] = useState<Suggestion>();
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  // Pick up a suggestion requested earlier (e.g. before a reload).
  useEffect(() => {
    if (!selected || suggestion) return;
    api<Suggestion[]>(`/projects/${projectId}/ai/suggestions`)
      .then((list) => {
        const s = list.find((x) => x.sectionId === section.id);
        if (s && alive.current) { setSuggestion(s); if (!s.proposedJson) void poll(s.id); }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  async function poll(id: string) {
    setWaiting(true);
    for (let i = 0; i < 45 && alive.current; i++) {
      await sleep(2000);
      try {
        const s = await api<Suggestion>(`/projects/${projectId}/ai/suggestions/${id}`);
        if (s.proposedJson || s.state !== "pending") { setSuggestion(s); setWaiting(false); return; }
      } catch (e) { setError((e as Error).message); setWaiting(false); return; }
    }
    if (alive.current) { setWaiting(false); setError("AI is taking longer than usual. Check back in a minute."); }
  }

  async function requestRework(instruction: string) {
    setError(undefined); setBusy(true);
    try {
      const s = await api<Suggestion>(`/projects/${projectId}/ai/sections/${section.id}/rework`, { method: "POST", body: JSON.stringify({ instruction }) });
      setSuggestion(s);
      setMode("view");
      void poll(s.id);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function decide(apply: boolean) {
    if (!suggestion) return;
    setBusy(true); setError(undefined);
    try {
      await api(`/projects/${projectId}/ai/suggestions/${suggestion.id}/${apply ? "apply" : "dismiss"}`, { method: "POST" });
      setSuggestion(undefined);
      if (apply) { await onChanged(); onNotice({ tone: "success", text: "Suggestion applied. Check any new flags before you publish." }); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function confirmClaim(c: Claim) {
    setError(undefined);
    try {
      await api(`/projects/${projectId}/claims/${c.id}/confirm`, { method: "POST" });
      await onChanged();
    } catch (e) { setError((e as Error).message); }
  }

  async function save(content: SectionContent) {
    setBusy(true); setError(undefined);
    try {
      await api(`/projects/${projectId}/sections/${section.id}`, { method: "PUT", body: JSON.stringify(content) });
      setMode("view");
      await onChanged();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const c = section.contentJson;
  return (
    <section
      className={styles.section}
      data-selected={selected || undefined}
      data-kind={section.kind}
      onClick={() => !selected && onSelect()}
      aria-label={`${section.kind} section${c.heading ? `: ${c.heading}` : ""}`}
    >
      {!selected && (
        <button className={styles.selectHit} onClick={onSelect} aria-label={`Select ${section.kind} section to edit`} />
      )}
      {selected && mode !== "edit" && (
        <div className={styles.toolbar} role="toolbar" aria-label="Section actions">
          <span className={styles.toolbarKind}>{section.kind}</span>
          <button className={styles.toolBtn} onClick={() => setMode("edit")}>Edit</button>
          <button id="rework-btn" className={styles.toolBtnBrand} onClick={() => setMode(mode === "rework" ? "view" : "rework")} aria-expanded={mode === "rework"} disabled={waiting}>
            <img src="/icons/sparkles.svg" alt="" width={14} height={14} className={styles.invertIcon} /> Rework with AI
          </button>
        </div>
      )}

      {mode === "edit" ? (
        <SectionForm content={c} busy={busy} onCancel={() => setMode("view")} onSave={(v) => void save(v)} />
      ) : (
        <SectionView content={c} kind={section.kind} />
      )}

      {section.claims.length > 0 && mode !== "edit" && (
        <div id={flagAnchor ? "flags" : undefined} className={styles.flags} aria-label="Details to confirm">
          {section.claims.map((cl) => (
            <span key={cl.id} className={styles.flag}>
              <img src="/sites/alert-warning-18.svg" alt="" width={18} height={18} />
              <span>{CLAIM_LABEL[cl.claimType] ?? cl.claimType}: “{cl.detectedText}” needs your confirmation</span>
              {selected && (
                <span className={styles.flagActions}>
                  <button onClick={() => void confirmClaim(cl)} aria-label={`Confirm ${cl.detectedText} is correct`}>Confirm</button>
                  <button onClick={() => setMode("edit")} aria-label={`Change ${cl.detectedText}`}>Change</button>
                </span>
              )}
            </span>
          ))}
        </div>
      )}

      {selected && mode === "rework" && (
        <ReworkPanel busy={busy} onCancel={() => setMode("view")} onSubmit={(i) => void requestRework(i)} />
      )}

      {waiting && (
        <div className={styles.suggestion} role="status" aria-live="polite">
          <div className={styles.pending}><span className={styles.spinner} aria-hidden /> AI is writing a suggestion. Nothing changes until you apply it.</div>
        </div>
      )}
      {suggestion?.proposedJson && suggestion.state === "pending" && !waiting && (
        <div className={styles.suggestion} aria-label="AI suggestion">
          <p className={styles.suggestionLabel}><img src="/icons/sparkles.svg" alt="" width={16} height={16} /> Suggestion · “{suggestion.instruction}”</p>
          <SectionView content={suggestion.proposedJson} kind={section.kind} compact />
          <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
            <Button variant="secondary" onClick={() => void decide(false)} disabled={busy}>Dismiss</Button>
            <Button onClick={() => void decide(true)} disabled={busy}>{busy ? "Applying…" : "Apply suggestion"}</Button>
          </div>
        </div>
      )}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}

function SectionView({ content: c, kind, compact }: { content: SectionContent; kind: string; compact?: boolean }) {
  const Heading = kind === "hero" && !compact ? "h1" : "h2";
  return (
    <div className={styles.sectionView} data-compact={compact || undefined}>
      {c.heading && <Heading className={kind === "hero" ? styles.heroHeading : styles.heading}>{c.heading}</Heading>}
      {c.body && <p className={styles.bodyText}>{c.body}</p>}
      {c.items && c.items.length > 0 && (
        <ul className={styles.items}>
          {c.items.map((it, i) => (
            <li key={i}>
              <div><strong>{it.title}</strong>{it.detail && <span className="muted"> · {it.detail}</span>}</div>
              {it.price && <span className={styles.price}>{it.price}</span>}
            </li>
          ))}
        </ul>
      )}
      {c.cta?.label && <span className={styles.ctaPreview}>{c.cta.label}</span>}
      {!c.heading && !c.body && !c.items?.length && !c.cta && <p className="muted">Empty section. Choose Edit to add text.</p>}
    </div>
  );
}

function SectionForm({ content, busy, onSave, onCancel }: { content: SectionContent; busy: boolean; onSave: (c: SectionContent) => void; onCancel: () => void }) {
  const [v, setV] = useState<SectionContent>(content);
  const setItem = (i: number, k: "title" | "detail" | "price", val: string) =>
    setV((s) => ({ ...s, items: (s.items ?? []).map((it, j) => (j === i ? { ...it, [k]: val } : it)) }));
  return (
    <form className={styles.form} onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <label className={styles.formField}>
        <span>Heading</span>
        <input className={styles.input} value={v.heading ?? ""} onChange={(e) => setV({ ...v, heading: e.target.value })} autoFocus />
      </label>
      <label className={styles.formField}>
        <span>Text</span>
        <textarea className={styles.textarea} rows={4} value={v.body ?? ""} onChange={(e) => setV({ ...v, body: e.target.value })} />
      </label>
      {v.items && v.items.length > 0 && (
        <fieldset className={styles.itemsEdit}>
          <legend>Items</legend>
          {v.items.map((it, i) => (
            <div key={i} className={styles.itemRow}>
              <input className={styles.input} aria-label={`Item ${i + 1} name`} value={it.title} onChange={(e) => setItem(i, "title", e.target.value)} />
              <input className={styles.input} aria-label={`Item ${i + 1} detail`} placeholder="Detail" value={it.detail ?? ""} onChange={(e) => setItem(i, "detail", e.target.value)} />
              <input className={styles.input} aria-label={`Item ${i + 1} price`} placeholder="Price" value={it.price ?? ""} onChange={(e) => setItem(i, "price", e.target.value)} />
            </div>
          ))}
        </fieldset>
      )}
      {v.cta && (
        <label className={styles.formField}>
          <span>Button text</span>
          <input className={styles.input} value={v.cta.label} onChange={(e) => setV({ ...v, cta: { ...v.cta!, label: e.target.value } })} />
        </label>
      )}
      <p className={styles.hint}>Text you type counts as confirmed by you, so flags on changed details are cleared.</p>
      <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save section"}</Button>
      </div>
    </form>
  );
}

function ReworkPanel({ busy, onSubmit, onCancel }: { busy: boolean; onSubmit: (instruction: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  return (
    <form className={styles.rework} onSubmit={(e) => { e.preventDefault(); onSubmit(text.trim() || QUICK_INSTRUCTIONS[0]!); }}>
      <p className={styles.smallLabel}>How should AI rework this section?</p>
      <div className={styles.quick}>
        {QUICK_INSTRUCTIONS.map((q) => (
          <button key={q} type="button" className="chip" aria-pressed={text === q} onClick={() => setText(q)}>{q}</button>
        ))}
      </div>
      <label className={styles.srOnly} htmlFor="rework-instruction">Your own instruction</label>
      <input id="rework-instruction" className={styles.input} placeholder="Or describe the change, e.g. mention we deliver on Sundays" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
        <Button type="button" variant="plain" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? "Asking…" : "Get suggestion"}</Button>
      </div>
    </form>
  );
}
