"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { CoachMarks, type Tip } from "@/components/CoachMark";
import { Modal } from "@/components/Modal";
import { api, ApiError } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import { sleep, type Section, type SitePage } from "../../_shared/site";
import { DEFAULT_THEME, normaliseTheme, type SiteTheme } from "../../_shared/theme";
import { IconBag, IconButton, IconDesktop, IconImage, IconPhone, IconPlus, IconRedo, IconTablet, IconTemplate, IconText, IconUndo } from "./Icons";
import { DesignPanel, type ThemeSaveState } from "./DesignPanel";
import { Inspector } from "./Inspector";
import { ADDABLE_KINDS, KIND_HINT, kindLabel, type EditorContent, type Notice } from "./kinds";
import { PagesPanel } from "./PagesPanel";
import { TemplateGallery } from "./TemplateGallery";
import { Preview } from "./Preview";
import styles from "./editor.module.css";

const ALL_TIPS: Tip[] = [
  { targetId: "pages-panel", title: "Your pages", body: "Add, rename, reorder or remove pages here. Navigation updates as you go." },
  { targetId: "rework-btn", title: "Improve any section with AI", body: "Select a section and choose Rework with AI. You see the suggestion first, and nothing changes until you apply it." },
  { targetId: "flags", title: "Check the flags", body: "Flags mark details AI couldn’t confirm, like prices or hours. Fix them before you publish." },
  { targetId: "publish-btn", title: "Publish when ready", body: "Preview on a phone first. Visitors keep seeing the old version until your new one is live." },
];

const NOT_YET = "This isn’t available yet. We’re still building it.";
const DEVICES = [
  { id: "desktop", label: "Desktop", width: "100%", Icon: IconDesktop },
  { id: "tablet", label: "Tablet", width: "720px", Icon: IconTablet },
  { id: "phone", label: "Phone", width: "380px", Icon: IconPhone },
] as const;
type Device = (typeof DEVICES)[number]["id"];
type SaveState = "idle" | "saving" | "saved" | "error";
type Tab = "pages" | "preview" | "edit";
type Change = { id: string; area: string; summary: string };
type HistoryEntry = { id: string; before: EditorContent; after: EditorContent; at: number };

const MAX_HISTORY = 100;
const AUTOSAVE_MS = 800;

export default function EditorPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  return (
    <AppShell active="Design" width={1400}>
      <Editor projectId={projectId} />
    </AppShell>
  );
}

function Editor({ projectId }: { projectId: string }) {
  const { workspace, project, projects, loading: wsLoading, refresh } = useWorkspace();
  const summary = projects.find((p) => p.id === projectId);
  const isStore = (summary?.type ?? project?.type) === "store";
  const businessName = (project?.id === projectId ? project.brief?.businessName : undefined) ?? summary?.name ?? project?.name ?? "Your site";

  const [pages, setPages] = useState<SitePage[] | null>(null);
  const pagesRef = useRef<SitePage[] | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [pageId, setPageId] = useState<string>();
  const [selectedId, setSelectedId] = useState<string>();
  const [notice, setNotice] = useState<Notice>();
  const [tips, setTips] = useState<Tip[] | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [tab, setTab] = useState<Tab>("preview");
  const [save, setSave] = useState<SaveState>("idle");
  const [pending, setPending] = useState(0);
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Section>();
  const [structBusy, setStructBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [theme, setTheme] = useState<SiteTheme>(DEFAULT_THEME);
  const [themeState, setThemeState] = useState<ThemeSaveState>("idle");
  const [panelMode, setPanelMode] = useState<"section" | "design">("section");
  const themeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [, bump] = useReducer((n: number) => n + 1, 0);

  const dirty = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inflight = useRef<Promise<void>>(Promise.resolve());
  const undoStack = useRef<HistoryEntry[]>([]);
  const redoStack = useRef<HistoryEntry[]>([]);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  const setBoth = (p: SitePage[]) => { pagesRef.current = p; setPages(p); };
  const findSection = (id: string) => pagesRef.current?.flatMap((p) => p.sections).find((s) => s.id === id);

  /* ------------------------------------------------------------ loading */

  /** Loads pages. Sections with unsaved local edits keep their local text. */
  const load = useCallback(async () => {
    try {
      const server = await api<SitePage[]>(`/projects/${projectId}/pages`); // existing endpoint
      const local = new Map<string, Section>();
      pagesRef.current?.forEach((p) => p.sections.forEach((s) => local.set(s.id, s)));
      const merged = server.map((p) => ({
        ...p,
        sections: p.sections.map((s) => (dirty.current.has(s.id) && local.has(s.id) ? { ...s, contentJson: local.get(s.id)!.contentJson } : s)),
      }));
      pagesRef.current = merged;
      setPages(merged);
      setLoadError(undefined);
      return merged;
    } catch (e) {
      setLoadError((e as Error).message);
      return null;
    }
  }, [projectId]);

  const loadChanges = useCallback(async () => {
    try {
      // CONTRACT: editor.changes
      const list = await api<Change[]>(`/projects/${projectId}/changes`);
      setChanges(Array.isArray(list) ? list : null);
    } catch { setChanges(null); }
  }, [projectId]);

  useEffect(() => {
    if (wsLoading || !workspace) return;
    void load().then((p) => {
      if (p?.length) {
        setPageId((cur) => cur ?? p[0]!.id);
        setSelectedId((cur) => cur ?? p[0]!.sections[0]?.id);
      }
    });
    void loadChanges();
  }, [wsLoading, workspace, load, loadChanges]);

  const page = pages?.find((p) => p.id === pageId) ?? pages?.[0];
  const selected = page?.sections.find((s) => s.id === selectedId);

  /* ------------------------------------------------------------ autosave */

  const flush = useCallback((): Promise<void> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = undefined; }
    const run = async () => {
      while (dirty.current.size) {
        setSave("saving");
        let failed = false;
        for (const id of [...dirty.current]) {
          const sec = pagesRef.current?.flatMap((p) => p.sections).find((s) => s.id === id);
          if (!sec) { dirty.current.delete(id); continue; }
          const sent = JSON.stringify(sec.contentJson);
          try {
            await api(`/projects/${projectId}/sections/${id}`, { method: "PUT", body: sent }); // existing endpoint
            const now = pagesRef.current?.flatMap((p) => p.sections).find((s) => s.id === id);
            if (!now || JSON.stringify(now.contentJson) === sent) dirty.current.delete(id);
          } catch { failed = true; }
        }
        setPending(dirty.current.size);
        if (failed) {
          setSave("error");
          timer.current = setTimeout(() => void flushRef.current(), 4000);
          return;
        }
      }
      setSave("saved");
      void load(); // picks up claims that changed with the edit
      void loadChanges();
      void refresh();
    };
    inflight.current = inflight.current.then(run, run);
    return inflight.current;
  }, [projectId, load, loadChanges, refresh]);
  flushRef.current = flush;

  const scheduleSave = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), AUTOSAVE_MS);
  };

  useEffect(() => {
    if (save !== "saved") return;
    const t = setTimeout(() => setSave((s) => (s === "saved" ? "idle" : s)), 2500);
    return () => clearTimeout(t);
  }, [save]);

  // Warn before leaving with edits that are not saved yet; save what we can when leaving the screen.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current.size) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); if (dirty.current.size) void flushRef.current(); };
  }, []);

  /** Applies new content to a section on screen and queues it for saving. */
  const applyContent = (id: string, next: EditorContent) => {
    const cur = pagesRef.current;
    if (!cur) return;
    setBoth(cur.map((p) => ({ ...p, sections: p.sections.map((s) => (s.id === id ? { ...s, contentJson: next } : s)) })));
    dirty.current.add(id);
    setPending(dirty.current.size);
    setSave((s) => (s === "error" ? s : "idle"));
    scheduleSave();
  };

  /* ------------------------------------------------------------ undo / redo */

  const edit = (id: string, next: EditorContent) => {
    const before = findSection(id)?.contentJson as EditorContent | undefined;
    if (!before) return;
    const now = Date.now();
    const top = undoStack.current[undoStack.current.length - 1];
    if (top && top.id === id && now - top.at < 1200) { top.after = next; top.at = now; }
    else {
      undoStack.current.push({ id, before, after: next, at: now });
      if (undoStack.current.length > MAX_HISTORY) undoStack.current.shift();
    }
    redoStack.current = [];
    applyContent(id, next);
    bump();
  };

  const undo = () => {
    let e = undoStack.current.pop();
    while (e && !findSection(e.id)) e = undoStack.current.pop();
    if (e) { redoStack.current.push(e); jumpTo(e.id); applyContent(e.id, e.before); }
    bump();
  };
  const redo = () => {
    let e = redoStack.current.pop();
    while (e && !findSection(e.id)) e = redoStack.current.pop();
    if (e) { undoStack.current.push({ ...e, at: 0 }); jumpTo(e.id); applyContent(e.id, e.after); }
    bump();
  };
  const jumpTo = (sectionId: string) => {
    const p = pagesRef.current?.find((x) => x.sections.some((s) => s.id === sectionId));
    if (p) setPageId(p.id);
    setSelectedId(sectionId);
  };

  const undoRef = useRef(undo); undoRef.current = undo;
  const redoRef = useRef(redo); redoRef.current = redo;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undoRef.current(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redoRef.current(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ------------------------------------------------------------ structure (CONTRACT: editor.structure) */

  async function contract(path: string, method: "POST" | "DELETE", body?: unknown): Promise<{ ok: true; data: any } | { ok: false; message: string }> {
    try {
      const data = await api<any>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
      return { ok: true, data };
    } catch (e) {
      const st = e instanceof ApiError ? e.status : 0;
      return { ok: false, message: st === 404 || st === 405 || st === 501 ? NOT_YET : (e as Error).message };
    }
  }

  async function afterStructure(message?: string, focusId?: string) {
    const p = await load();
    void loadChanges();
    void refresh();
    if (focusId && p?.some((x) => x.sections.some((s) => s.id === focusId))) setSelectedId(focusId);
    if (message) setNotice({ tone: "success", text: message });
  }

  async function addSection(kind: string) {
    if (!page) return;
    setMenuOpen(false);
    setStructBusy(true);
    await flush();
    const at = selected ? page.sections.findIndex((s) => s.id === selected.id) + 1 : page.sections.length;
    const r = await contract(`/projects/${projectId}/pages/${page.id}/sections`, "POST", { kind, position: at }); // CONTRACT: editor.structure
    if (r.ok) await afterStructure(`${kindLabel(kind)} section added.`, r.data?.id);
    else setNotice({ tone: "warning", text: r.message });
    setStructBusy(false);
  }

  async function duplicateSection(id: string) {
    setStructBusy(true);
    await flush();
    const r = await contract(`/projects/${projectId}/sections/${id}/duplicate`, "POST"); // CONTRACT: editor.structure
    if (r.ok) await afterStructure("Section duplicated.", r.data?.id);
    else setNotice({ tone: "warning", text: r.message });
    setStructBusy(false);
  }

  async function deleteSection() {
    if (!confirmDelete) return;
    const id = confirmDelete.id;
    setStructBusy(true);
    await flush();
    const r = await contract(`/projects/${projectId}/sections/${id}`, "DELETE"); // CONTRACT: editor.structure
    setConfirmDelete(undefined);
    if (r.ok) {
      const idx = page?.sections.findIndex((s) => s.id === id) ?? 0;
      const neighbour = page?.sections[idx + 1] ?? page?.sections[idx - 1];
      setSelectedId(neighbour?.id);
      await afterStructure("Section deleted.");
    } else setNotice({ tone: "warning", text: r.message });
    setStructBusy(false);
  }

  async function moveSection(id: string, direction: "up" | "down") {
    if (!page) return;
    setStructBusy(true);
    await flush();
    const r = await contract(`/projects/${projectId}/sections/${id}/move`, "POST", { direction }); // CONTRACT: editor.structure
    if (r.ok) await afterStructure(undefined, id);
    else if (r.message === NOT_YET) {
      // Fallback: swap the text of two neighbours of the same kind through the existing save endpoint.
      const i = page.sections.findIndex((s) => s.id === id);
      const a = page.sections[i];
      const b = page.sections[direction === "up" ? i - 1 : i + 1];
      if (a && b && a.kind === b.kind) {
        const ac = a.contentJson as EditorContent;
        applyContent(a.id, b.contentJson as EditorContent);
        applyContent(b.id, ac);
        setSelectedId(b.id);
        setNotice({ tone: "success", text: "Section moved." });
      } else setNotice({ tone: "warning", text: "Moving sections around isn’t available yet." });
    } else setNotice({ tone: "warning", text: r.message });
    setStructBusy(false);
  }

  async function reorderPage(id: string, direction: "up" | "down") {
    const list = pagesRef.current;
    if (!list) return;
    const i = list.findIndex((p) => p.id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= list.length) return;
    const ids = list.map((p) => p.id);
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    const r = await contract(`/projects/${projectId}/pages/reorder`, "POST", { pageIds: ids }); // CONTRACT: editor.structure
    if (r.ok) await afterStructure("Page order updated.");
    else setNotice({ tone: "warning", text: r.message === NOT_YET ? "Reordering pages isn’t available yet." : r.message });
  }

  /* ------------------------------------------------------------ dock actions */

  const needSection = () => setNotice({ tone: "warning", text: "Select a section on the page first." });
  const focusSoon = (id: string) => { setTab("edit"); requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.focus())); };

  function dockImage() {
    if (!selected) return needSection();
    focusSoon("insp-image");
  }
  function dockButton() {
    if (!selected) return needSection();
    const c = selected.contentJson as EditorContent;
    if (!c.cta) edit(selected.id, { ...c, cta: { label: "Get in touch", action: "enquiry" } });
    focusSoon("insp-cta");
  }

  // Close the add menu on outside click or Escape.
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const down = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [menuOpen]);

  // Start the walkthrough once the editor has content, using only steps whose targets are on screen.
  useEffect(() => {
    if (tips || !page || !selected) return;
    const id = requestAnimationFrame(() => setTips(ALL_TIPS.filter((t) => document.getElementById(t.targetId))));
    return () => cancelAnimationFrame(id);
  }, [tips, page, selected]);

  /* ------------------------------------------------------------ render */

  const openClaims = pages?.flatMap((p) => p.sections.flatMap((s) => s.claims)).length ?? 0;
  const hasUnpublished = summary?.hasUnpublished ?? project?.hasUnpublished ?? false;
  const base = changes
    ? changes.length ? `${changes.length} unpublished change${changes.length === 1 ? "" : "s"}` : "No unpublished changes"
    : hasUnpublished || pending > 0 ? "Unpublished changes" : "No unpublished changes";
  const saveText = save === "saving" ? "Saving…" : save === "error" ? "Couldn’t save, retrying" : save === "saved" ? "Saved" : pending > 0 ? "Saving soon…" : "autosaved";
  const width = DEVICES.find((d) => d.id === device)!.width;

  const actions = {
    move: (id: string, d: "up" | "down") => void moveSection(id, d),
    duplicate: (id: string) => void duplicateSection(id),
    remove: (id: string) => setConfirmDelete(findSection(id)),
  };

  useEffect(() => {
    let live = true;
    api<unknown>(`/projects/${projectId}/theme`).then((t) => { if (live) setTheme(normaliseTheme(t)); }).catch(() => {});
    return () => { live = false; };
  }, [projectId]);

  /** The preview updates at once; the design is saved a moment after the last change. */
  function changeTheme(next: SiteTheme) {
    setTheme(next);
    setThemeState("saving");
    clearTimeout(themeTimer.current);
    themeTimer.current = setTimeout(async () => {
      try {
        await api(`/projects/${projectId}/theme`, { method: "PUT", body: JSON.stringify(next) });
        setThemeState("saved");
        void loadChanges();
        void refresh();
      } catch { setThemeState("error"); }
    }, 700);
  }

  const afterServer = useCallback(async () => { await load(); void loadChanges(); void refresh(); }, [load, loadChanges, refresh]);

  return (
    <div className={styles.screen}>
      <header className={styles.head}>
        <div className={styles.titleBlock}>
          <p className="eyebrow">Design &amp; pages</p>
          <h1>{page ? `${page.title} page` : "Design & pages"}</h1>
          <p className={styles.status} role="status" aria-live="polite" data-state={save}>{base} · {saveText}</p>
        </div>
        <div className={styles.headActions}>
          <div role="radiogroup" aria-label="Preview size" className={styles.devices}>
            {DEVICES.map(({ id, label, Icon }) => (
              <label key={id} title={label}>
                <input type="radio" name="device" value={id} checked={device === id} onChange={() => setDevice(id)} />
                <span><Icon /> <span className={styles.deviceLabel}>{label}</span></span>
              </label>
            ))}
          </div>
          <Link href={`/sites/${projectId}/preview`} className={styles.linkBtn} data-variant="secondary">Preview</Link>
          <Link href={`/sites/${projectId}/domain`} className={styles.linkBtn} data-variant="primary" id="publish-btn">Publish changes</Link>
        </div>
      </header>

      {notice && (
        <div className={styles.notice} data-tone={notice.tone} role="status">
          <span>{notice.text}</span>
          <button type="button" className={styles.noticeClose} onClick={() => setNotice(undefined)} aria-label="Dismiss message">✕</button>
        </div>
      )}
      {openClaims > 0 && <p className={styles.flagCount} role="status">{openClaims} detail{openClaims === 1 ? "" : "s"} to check before you publish</p>}

      <div className={styles.tabs} role="tablist" aria-label="Editor panels">
        {([["pages", "Pages"], ["preview", "Preview"], ["edit", "Edit"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      <div className={styles.canvas}>
        <aside id="panel-pages" className={styles.panel} data-side="left" data-show={tab === "pages" || undefined} aria-label="Pages and sections">
          <PagesPanel
            projectId={projectId}
            pages={pages}
            current={page}
            selectedId={selected?.id}
            onSelectPage={(id) => { setPageId(id); setSelectedId(pages?.find((p) => p.id === id)?.sections[0]?.id); }}
            onSelectSection={(id) => { setSelectedId(id); setTab("preview"); }}
            onChanged={async (focusId, n) => {
              const p = await load();
              void refresh();
              if (focusId) { setPageId(focusId); setSelectedId(undefined); }
              else if (p && !p.some((x) => x.id === pageId)) { setPageId(p[0]?.id); setSelectedId(p[0]?.sections[0]?.id); }
              if (n) setNotice(n);
            }}
            onReorder={(id, d) => void reorderPage(id, d)}
          />
        </aside>

        <main className={styles.stage} id="panel-preview" data-show={tab === "preview" || undefined} aria-busy={pages === null} aria-label="Page preview">
          {loadError ? (
            <div className={`card ${styles.empty}`} role="alert">
              <h3>We couldn’t load your pages</h3>
              <p className="muted">{loadError}</p>
              <Button onClick={() => void load()}>Try again</Button>
            </div>
          ) : pages === null ? (
            <div className={styles.frame} aria-label="Loading pages" style={{ "--frame-w": width } as CSSProperties}>
              {[0, 1, 2].map((i) => (
                <div key={i} className={styles.skeletonSection}>
                  <div className="skeleton" style={{ height: 28, width: "55%" }} />
                  <div className="skeleton" style={{ height: 16, width: "90%" }} />
                  <div className="skeleton" style={{ height: 16, width: "70%" }} />
                </div>
              ))}
            </div>
          ) : pages.length === 0 ? (
            <GenerateDraft projectId={projectId} hasBrief={!!project?.brief} title="Your site has no pages yet" extra={<Button variant="secondary" onClick={() => setGalleryOpen(true)}>Start from a template</Button>} onReady={async () => {
              const p = await load();
              void refresh();
              if (p?.length) { setPageId(p[0]!.id); setSelectedId(p[0]!.sections[0]?.id); }
            }} />
          ) : page && page.sections.length === 0 ? (
            <div className={styles.frame} style={{ "--frame-w": width } as CSSProperties}>
              <GenerateDraft projectId={projectId} hasBrief={!!project?.brief} title="This page is empty" inline
                onReady={async () => { await load(); void refresh(); }}
                extra={<><Button variant="secondary" onClick={() => setGalleryOpen(true)}>Start from a template</Button><Button variant="secondary" onClick={() => void addSection("text")} disabled={structBusy}>Add section</Button></>} />
            </div>
          ) : page && (
            <Preview
              projectId={projectId}
              businessName={businessName}
              pages={pages}
              page={page}
              selectedId={selected?.id}
              width={width}
              device={device}
              theme={theme}
              onSelect={(id) => { setSelectedId(id); setPanelMode("section"); }}
              onSelectPage={(id) => { setPageId(id); setSelectedId(pages.find((p) => p.id === id)?.sections[0]?.id); }}
              actions={actions}
            />
          )}
        </main>

        <aside id="panel-edit" className={styles.panel} data-side="right" data-show={tab === "edit" || undefined} aria-label="Section settings">
          <div className={styles.modeSwitch} role="group" aria-label="What to edit">
            <button type="button" aria-pressed={panelMode === "section"} onClick={() => setPanelMode("section")}>Section</button>
            <button type="button" id="design-tab" aria-pressed={panelMode === "design"} onClick={() => setPanelMode("design")}>Design</button>
          </div>
          {panelMode === "design" ? (
            <DesignPanel theme={theme} state={themeState} onChange={changeTheme} />
          ) : (
            <Inspector
              projectId={projectId}
              section={selected}
              onChange={(next) => selected && edit(selected.id, next)}
              beforeServer={flush}
              afterServer={afterServer}
              onNotice={setNotice}
            />
          )}
        </aside>
      </div>

      <div className={styles.dock} role="toolbar" aria-label="Add to page">
        <span className={styles.dockLabel}>Add to page</span>
        <div className={styles.menuWrap} ref={menuRef}>
          <button type="button" className={styles.dockBtn} aria-haspopup="menu" aria-expanded={menuOpen} disabled={!page || structBusy} onClick={() => setMenuOpen((o) => !o)}>
            <IconPlus /> Add section
          </button>
          {menuOpen && (
            <ul className={styles.menu} role="menu" aria-label="Section kinds">
              {ADDABLE_KINDS.filter((k) => k !== "products" || isStore).map((k) => (
                <li key={k} role="none">
                  <button type="button" role="menuitem" className={styles.menuItem} onClick={() => void addSection(k)}>
                    <strong>{kindLabel(k)}</strong><span>{KIND_HINT[k]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" className={styles.dockBtn} disabled={!page || structBusy} onClick={() => void addSection("text")}><IconText /> Text</button>
        <button type="button" className={styles.dockBtn} disabled={!page} onClick={dockImage}><IconImage /> Image</button>
        {isStore && <button type="button" className={styles.dockBtn} disabled={!page || structBusy} onClick={() => void addSection("products")}><IconBag /> Products</button>}
        <button type="button" className={styles.dockBtn} disabled={!page} onClick={dockButton}><IconButton /> Button</button>
        <button type="button" className={styles.dockBtn} disabled={!pages} onClick={() => setGalleryOpen(true)}><IconTemplate /> Templates</button>
        <span className={styles.dockSep} aria-hidden />
        <button type="button" className={styles.dockBtn} onClick={undo} disabled={undoStack.current.length === 0} aria-label="Undo" title="Undo (Ctrl+Z)"><IconUndo /> <span className={styles.dockText}>Undo</span></button>
        <button type="button" className={styles.dockBtn} onClick={redo} disabled={redoStack.current.length === 0} aria-label="Redo" title="Redo (Shift+Ctrl+Z)"><IconRedo /> <span className={styles.dockText}>Redo</span></button>
      </div>

      {galleryOpen && (
        <TemplateGallery
          projectId={projectId}
          isStore={isStore}
          hasContent={!!pages?.some((x) => x.sections.length > 0)}
          onClose={() => setGalleryOpen(false)}
          onApplied={async (name) => {
            const p = await load();
            void refresh();
            const t = await api<SiteTheme>(`/projects/${projectId}/theme`).catch(() => undefined);
            if (t) setTheme(normaliseTheme(t));
            if (p?.length) { setPageId(p[0]!.id); setSelectedId(p[0]!.sections[0]?.id); }
            setNotice({ tone: "success", text: `Started from the ${name} template. Edit anything here, or use “Rework with AI” on a section.` } as Notice);
          }}
        />
      )}

      {confirmDelete && (
        <Modal label="Delete section" width={440}>
          <h3>Delete this {kindLabel(confirmDelete.kind).toLowerCase()} section?</h3>
          <p className="muted">It is removed from your draft. Your live site doesn’t change until you publish.</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button variant="secondary" onClick={() => setConfirmDelete(undefined)} disabled={structBusy}>Keep section</Button>
            <Button onClick={() => void deleteSection()} disabled={structBusy} style={{ background: "var(--critical-text)" }}>{structBusy ? "Deleting…" : "Delete section"}</Button>
          </div>
        </Modal>
      )}

      {tips && tips.length > 0 && <CoachMarks tips={tips} storageKey="krepton.tips.editor" />}
    </div>
  );
}

/* ---------------------------------------------------------------- Empty state: AI first draft */

function GenerateDraft({ projectId, hasBrief, title, inline, extra, onReady }: {
  projectId: string; hasBrief: boolean; title: string; inline?: boolean; extra?: ReactNode; onReady: () => Promise<void>;
}) {
  const [state, setState] = useState<"idle" | "pending" | "slow">("idle");
  const [error, setError] = useState<string>();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  async function generate() {
    setError(undefined);
    setState("pending");
    try {
      await api(`/projects/${projectId}/ai/draft`, { method: "POST" }); // existing endpoint
      // A background worker writes the draft; poll for sections for up to about 2 minutes.
      for (let i = 0; i < 60 && alive.current; i++) {
        await sleep(2000);
        const list = await api<SitePage[]>(`/projects/${projectId}/pages`);
        if (list.some((p) => p.sections.length)) return void (await onReady());
        if (i === 15) setState("slow");
      }
      if (alive.current) { setState("idle"); setError("Your draft is taking longer than usual. Leave this page open or come back in a few minutes."); }
    } catch (e) {
      if (alive.current) { setState("idle"); setError((e as Error).message); }
    }
  }

  return (
    <div className={inline ? styles.emptyInline : `card ${styles.empty}`}>
      <span className={styles.emptyIcon} aria-hidden><img src="/icons/sparkles.svg" alt="" width={24} height={24} /></span>
      <h3>{title}</h3>
      <p className="muted">AI writes a first draft from your business brief. It uses only facts you gave us and flags anything it couldn’t confirm. You can also add sections yourself.</p>
      {state === "idle" ? (
        <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          {hasBrief ? <Button onClick={() => void generate()}>Generate first draft with AI</Button> : (
            <>
              <p className={styles.error}>Finish your business brief first so AI has facts to work from.</p>
              <Link href={`/sites/${projectId}/brief`} className={styles.linkBtn} data-variant="primary">Open the brief</Link>
            </>
          )}
          {extra}
        </div>
      ) : (
        <div className={styles.pending} role="status" aria-live="polite">
          <span className={styles.spinner} aria-hidden />
          {state === "pending" ? "Writing your pages… this usually takes under a minute." : "Still working. Large sites can take a little longer."}
        </div>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error} {/brief/i.test(error) && <Link href={`/sites/${projectId}/brief`}>Open the brief</Link>}
        </p>
      )}
    </div>
  );
}
