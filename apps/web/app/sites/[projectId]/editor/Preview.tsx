"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import type { Section, SitePage } from "../../_shared/site";
import { IconCopy, IconDown, IconTrash, IconUp } from "./Icons";
import { kindLabel, visibleOn, type DeviceId, type EditorContent } from "./kinds";
import { themeVars, type SiteTheme } from "../../_shared/theme";
import { useAssetUrl } from "./useAssetUrl";
import styles from "./editor.module.css";

export type SectionActions = {
  move: (id: string, dir: "up" | "down") => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
};

/** The page drawn like the published site: nav, then each section. Clicking a section selects it. */
export function Preview({ projectId, businessName, pages, page, selectedId, width, device, theme, onSelect, onSelectPage, actions }: {
  projectId: string;
  businessName: string;
  pages: SitePage[];
  page: SitePage;
  selectedId?: string;
  width: string;
  device: DeviceId;
  theme: SiteTheme;
  onSelect: (id: string) => void;
  onSelectPage: (id: string) => void;
  actions: SectionActions;
}) {
  const refs = useRef(new Map<string, HTMLElement>());

  // Scroll the selected section into view when it is chosen from the list or by keyboard.
  useEffect(() => {
    if (!selectedId) return;
    const el = refs.current.get(selectedId);
    if (el && !el.matches(":hover")) el.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [selectedId]);

  return (
    <div className={styles.frame} style={{ "--frame-w": width, ...themeVars(theme) } as CSSProperties} data-themed="" data-header={theme.header} data-btn={theme.button} data-testid="preview-frame">
      <nav className={styles.siteNav} aria-label="Site navigation (preview)">
        <strong className={styles.siteBrand}>{businessName}</strong>
        <ul>
          {pages.map((p) => (
            <li key={p.id}>
              <button type="button" aria-current={p.id === page.id ? "page" : undefined} onClick={() => onSelectPage(p.id)}>{p.title}</button>
            </li>
          ))}
        </ul>
      </nav>
      {page.sections.map((s, i) => (
        <PreviewSection
          key={s.id}
          projectId={projectId}
          section={s}
          first={i === 0}
          last={i === page.sections.length - 1}
          selected={s.id === selectedId}
          device={device}
          setRef={(el) => { if (el) refs.current.set(s.id, el); else refs.current.delete(s.id); }}
          onSelect={() => onSelect(s.id)}
          actions={actions}
        />
      ))}
    </div>
  );
}

function PreviewSection({ projectId, section, first, last, selected, device, setRef, onSelect, actions }: {
  projectId: string;
  section: Section;
  first: boolean;
  last: boolean;
  selected: boolean;
  device: DeviceId;
  setRef: (el: HTMLElement | null) => void;
  onSelect: () => void;
  actions: SectionActions;
}) {
  const c = section.contentJson as EditorContent;
  const isHero = section.kind === "hero";
  const layout = c.layout ?? (isHero ? "split" : undefined);
  const bg = c.background ?? (isHero ? "cream" : undefined);
  const hidden = !visibleOn(c, device);
  const label = c.name?.trim() || kindLabel(section.kind);
  const url = useAssetUrl(projectId, c.imageAssetId);
  const Heading = isHero ? "h1" : "h2";
  const showImage = !!c.imageAssetId;
  const empty = !c.heading && !c.body && !c.items?.length && !c.cta?.label && !showImage;

  return (
    <section
      ref={setRef}
      className={styles.pSection}
      data-kind={section.kind}
      data-layout={layout}
      data-bg={bg}
      data-selected={selected || undefined}
      data-hidden={hidden || undefined}
      data-photo={layout === "photo" && url ? "" : undefined}
      style={layout === "photo" && url ? { backgroundImage: `url("${url}")` } : undefined}
      aria-label={`${label} section${c.heading ? `: ${c.heading}` : ""}${hidden ? ` (hidden on ${device})` : ""}`}
      onClick={onSelect}
    >
      <button type="button" className={styles.pSelect} onClick={(e) => { e.stopPropagation(); onSelect(); }} aria-pressed={selected} aria-label={`Select ${kindLabel(section.kind)} section${c.heading ? `: ${c.heading}` : ""}`} />
      {hidden && <span className={styles.pHidden}>Hidden on {device}</span>}
      {section.claims.length > 0 && <span className={styles.pFlag}>{section.claims.length} to check</span>}
      {selected && (
        <div className={styles.pToolbar} role="toolbar" aria-label={`${kindLabel(section.kind)} section actions`}>
          <button type="button" className={styles.pTool} aria-label="Move section up" title="Move up" disabled={first} onClick={(e) => { e.stopPropagation(); actions.move(section.id, "up"); }}><IconUp /></button>
          <button type="button" className={styles.pTool} aria-label="Move section down" title="Move down" disabled={last} onClick={(e) => { e.stopPropagation(); actions.move(section.id, "down"); }}><IconDown /></button>
          <button type="button" className={styles.pTool} aria-label="Duplicate section" title="Duplicate" onClick={(e) => { e.stopPropagation(); actions.duplicate(section.id); }}><IconCopy /></button>
          <button type="button" className={styles.pTool} data-danger aria-label="Delete section" title="Delete" onClick={(e) => { e.stopPropagation(); actions.remove(section.id); }}><IconTrash /></button>
        </div>
      )}
      <div className={styles.pInner}>
        <div className={styles.pText}>
          {c.heading && <Heading>{c.heading}</Heading>}
          {c.body && <p className={styles.pBody}>{c.body}</p>}
          {c.items && c.items.length > 0 && (
            <ul className={styles.pItems}>
              {c.items.map((it, i) => (
                <li key={i}>
                  <span><strong>{it.title}</strong>{it.detail && <span> {it.detail}</span>}</span>
                  {it.price && <em>{it.price}</em>}
                </li>
              ))}
            </ul>
          )}
          {c.cta?.label && <span className={styles.pBtn}>{c.cta.label}</span>}
          {empty && <p className={styles.pEmpty}>This {kindLabel(section.kind).toLowerCase()} section is empty. Fill it in on the right.</p>}
        </div>
        {showImage && layout !== "photo" && (url
          ? <img className={styles.pImage} src={url} alt={c.imageDecorative ? "" : c.imageAlt ?? ""} />
          : <div className={styles.pImage} data-loading aria-hidden />)}
      </div>
    </section>
  );
}
