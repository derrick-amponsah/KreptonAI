"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { CLAIM_LABEL, sleep, type Claim, type Section, type Suggestion } from "../../_shared/site";
import { IconPlus, IconTrash } from "./Icons";
import {
  ALLOWED_IMAGES, BACKGROUNDS, CTA_ACTIONS, DEVICE_IDS, ITEM_KINDS, ITEM_LABELS, LAYOUTS, MAX_IMAGE_BYTES, kindLabel, slugify, visibleOn,
  type EditorContent, type Notice,
} from "./kinds";
import { useAssetUrl } from "./useAssetUrl";
import styles from "./editor.module.css";

const QUICK_INSTRUCTIONS = ["Make it shorter", "Make it friendlier", "Make it more formal", "Add more detail"];

export function Inspector({ projectId, section, onChange, beforeServer, afterServer, onNotice }: {
  projectId: string;
  section?: Section;
  onChange: (next: EditorContent) => void;
  /** Saves pending edits so the server works from the latest text. */
  beforeServer: () => Promise<void>;
  /** Reloads the page from the server after it changed a section. */
  afterServer: () => Promise<void>;
  onNotice: (n: Notice) => void;
}) {
  if (!section) {
    return (
      <div className={styles.panelBody}>
        <h2 className={styles.panelTitle}>Edit</h2>
        <p className="muted" style={{ fontSize: 14 }}>Select a section on the page to change its text, image and button.</p>
      </div>
    );
  }
  return <InspectorFor key={section.id} {...{ projectId, section, onChange, beforeServer, afterServer, onNotice }} />;
}

function InspectorFor({ projectId, section, onChange, beforeServer, afterServer, onNotice }: {
  projectId: string; section: Section; onChange: (n: EditorContent) => void; beforeServer: () => Promise<void>; afterServer: () => Promise<void>; onNotice: (n: Notice) => void;
}) {
  const c = section.contentJson as EditorContent;
  const kind = section.kind;
  const isHero = kind === "hero";
  const hasItems = ITEM_KINDS.has(kind) || !!c.items?.length;
  const labels = ITEM_LABELS[kind] ?? ITEM_LABELS.menu!;
  const set = (patch: Partial<EditorContent>) => onChange({ ...c, ...patch });
  const setItem = (i: number, k: "title" | "detail" | "price", val: string) =>
    set({ items: (c.items ?? []).map((it, j) => (j === i ? { ...it, [k]: val } : it)) });

  return (
    <div className={styles.panelBody}>
      <h2 className={styles.panelTitle}>{c.name?.trim() || kindLabel(kind)}</h2>

      <fieldset className={styles.fieldset}>
        <legend>Section settings</legend>
        <label className={styles.field}>
          <span>Section name</span>
          <input id="insp-name" className={styles.input} value={c.name ?? ""} maxLength={60} placeholder={kindLabel(kind)} onChange={(e) => set({ name: e.target.value })} />
          <span className={styles.hint}>{slugify(c.name ?? "") ? `Visitors can jump straight here with a link ending in #${slugify(c.name ?? "")}.` : "Give it a name to rename it in your sections list and get a link that jumps to it."}</span>
        </label>
        <div role="group" aria-label="Show on" className={styles.field}>
          <span>Show on</span>
          <div className={styles.segmented}>
            {DEVICE_IDS.map((d) => {
              const on = visibleOn(c, d);
              const onlyOne = on && DEVICE_IDS.filter((x) => visibleOn(c, x)).length === 1;
              return (
                <label key={d} title={onlyOne ? "A section has to show on at least one screen" : undefined}>
                  <input type="checkbox" checked={on} disabled={onlyOne} onChange={(e) => set({ show: { ...c.show, [d]: e.target.checked } })} />
                  <span>{d === "desktop" ? "Desktop" : d === "tablet" ? "Tablet" : "Phone"}</span>
                </label>
              );
            })}
          </div>
          <span className={styles.hint}>Untick a screen to hide this section there. Use the Desktop, Tablet and Phone buttons above the preview to check each one.</span>
        </div>
      </fieldset>

      <label className={styles.field}>
        <span>{isHero ? "Headline" : "Heading"}</span>
        <input id="insp-heading" className={styles.input} value={c.heading ?? ""} onChange={(e) => set({ heading: e.target.value })} />
      </label>
      <label className={styles.field}>
        <span>{isHero ? "Body text" : "Text"}</span>
        <textarea className={styles.textarea} rows={4} value={c.body ?? ""} onChange={(e) => set({ body: e.target.value })} />
      </label>

      {hasItems && (
        <fieldset className={styles.fieldset}>
          <legend>Items</legend>
          {(c.items ?? []).map((it, i) => (
            <div key={i} className={styles.itemCard}>
              <input className={styles.input} aria-label={`Item ${i + 1}: ${labels.title}`} placeholder={labels.title} value={it.title} onChange={(e) => setItem(i, "title", e.target.value)} />
              <input className={styles.input} aria-label={`Item ${i + 1}: ${labels.detail}`} placeholder={labels.detail} value={it.detail ?? ""} onChange={(e) => setItem(i, "detail", e.target.value)} />
              <div className={styles.itemFoot}>
                <input className={styles.input} aria-label={`Item ${i + 1}: ${labels.price}`} placeholder={labels.price} value={it.price ?? ""} onChange={(e) => setItem(i, "price", e.target.value)} />
                <button type="button" className={styles.miniBtn} aria-label={`Remove item ${i + 1}`} onClick={() => set({ items: (c.items ?? []).filter((_, j) => j !== i) })}><IconTrash /></button>
              </div>
            </div>
          ))}
          <button type="button" className={styles.addPage} onClick={() => set({ items: [...(c.items ?? []), { title: "" }] })}><IconPlus /> Add item</button>
        </fieldset>
      )}

      {kind && (
        <>
          <fieldset className={styles.fieldset}>
            <legend>Layout</legend>
            <div className={styles.segmented}>
              {LAYOUTS.map((l) => (
                <label key={l.id}>
                  <input type="radio" name="layout" checked={(c.layout ?? "split") === l.id} onChange={() => set({ layout: l.id })} />
                  <span>{l.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className={styles.fieldset}>
            <legend>Background</legend>
            <div className={styles.swatches}>
              {BACKGROUNDS.map((b) => (
                <label key={b.id} className={styles.swatch} data-bg={b.id}>
                  <input type="radio" name="background" checked={(c.background ?? "cream") === b.id} onChange={() => set({ background: b.id })} />
                  <span className={styles.swatchChip} aria-hidden />
                  <span>{b.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}

      <fieldset className={styles.fieldset}>
        <legend>Button</legend>
        {c.cta ? (
          <>
            <label className={styles.field}>
              <span>Button label</span>
              <input id="insp-cta" className={styles.input} value={c.cta.label} onChange={(e) => set({ cta: { ...c.cta!, label: e.target.value } })} />
            </label>
            <label className={styles.field}>
              <span>What it does</span>
              <select className={styles.input} value={c.cta.action} onChange={(e) => set({ cta: { ...c.cta!, action: e.target.value as NonNullable<EditorContent["cta"]>["action"] } })}>
                {CTA_ACTIONS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </label>
            {c.cta.action === "link" && (
              <label className={styles.field}>
                <span>Button link</span>
                <input className={styles.input} inputMode="url" placeholder="https://… or /about" value={c.cta.target ?? ""} onChange={(e) => set({ cta: { ...c.cta!, target: e.target.value } })} />
              </label>
            )}
            <button type="button" className={styles.textBtn} data-danger onClick={() => set({ cta: undefined })}>Remove button</button>
          </>
        ) : (
          <button type="button" id="insp-cta" className={styles.addPage} onClick={() => set({ cta: { label: "Get in touch", action: "enquiry" } })}><IconPlus /> Add a button</button>
        )}
      </fieldset>

      <ImageControl projectId={projectId} content={c} onChange={set} />

      <ClaimsList projectId={projectId} claims={section.claims} beforeServer={beforeServer} afterServer={afterServer} />
      <ReworkBox projectId={projectId} sectionId={section.id} beforeServer={beforeServer} afterServer={afterServer} onNotice={onNotice} />

      <p className={styles.note}>Changes show on the page as you make them. Visitors see them once you publish.</p>
    </div>
  );
}

/* ---------------------------------------------------------------- Image */

function ImageControl({ projectId, content, onChange }: { projectId: string; content: EditorContent; onChange: (p: Partial<EditorContent>) => void }) {
  const [file, setFile] = useState<File>();
  const [alt, setAlt] = useState("");
  const [decorative, setDecorative] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const url = useAssetUrl(projectId, content.imageAssetId);

  function pick(f?: File) {
    setError(undefined);
    if (!f) return setFile(undefined);
    if (!ALLOWED_IMAGES.includes(f.type)) { setFile(undefined); return setError("Choose a PNG, JPG or WebP image."); }
    if (f.size > MAX_IMAGE_BYTES) { setFile(undefined); return setError("That image is too big. Images must be 8 MB or smaller."); }
    setFile(f);
  }

  async function upload() {
    if (!file) return setError("Choose an image first.");
    if (!decorative && !alt.trim()) return setError("Describe the image for people who can’t see it, or tick “Decorative image”.");
    setBusy(true); setError(undefined);
    try {
      const r = await api<{ asset: { id: string }; uploadUrl: string }>(`/projects/${projectId}/assets`, { // existing endpoint
        method: "POST",
        body: JSON.stringify({ fileName: file.name, mimeType: file.type, bytes: file.size, altText: decorative ? undefined : alt.trim(), isDecorative: decorative }),
      });
      let put: Response;
      try {
        put = await fetch(r.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      } catch {
        throw new Error("The upload didn’t go through. Check your connection and try again.");
      }
      if (!put.ok) throw new Error("The upload didn’t go through. Try again in a moment.");
      onChange({ imageAssetId: r.asset.id, imageAlt: decorative ? "" : alt.trim(), imageDecorative: decorative });
      setFile(undefined); setAlt(""); setDecorative(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <fieldset className={styles.fieldset}>
      <legend>Image</legend>
      {content.imageAssetId && (
        <div className={styles.thumbWrap}>
          {url ? <img src={url} alt={content.imageDecorative ? "" : content.imageAlt ?? ""} className={styles.thumb} /> : <div className={`skeleton ${styles.thumb}`} aria-hidden />}
          <p className="muted" style={{ fontSize: 12 }}>{content.imageDecorative ? "Marked as decorative." : content.imageAlt ? `Description: ${content.imageAlt}` : "No description saved."}</p>
          <button type="button" className={styles.textBtn} data-danger onClick={() => onChange({ imageAssetId: undefined, imageAlt: undefined, imageDecorative: undefined })}>Remove image</button>
        </div>
      )}
      <label className={styles.field}>
        <span>{content.imageAssetId ? "Replace image" : "Choose an image"}</span>
        <input id="insp-image" type="file" accept="image/png,image/jpeg,image/webp" className={styles.input} onChange={(e) => pick(e.target.files?.[0])} />
        <span className={styles.hint}>PNG, JPG or WebP. 8 MB at most.</span>
      </label>
      {file && (
        <>
          <label className={styles.field}>
            <span>Describe the image</span>
            <input className={styles.input} value={alt} disabled={decorative} onChange={(e) => setAlt(e.target.value)} placeholder="e.g. Fresh jollof rice on a plate" aria-describedby="alt-hint" />
            <span id="alt-hint" className={styles.hint}>Read out loud to people who use a screen reader.</span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} />
            <span>Decorative image (no description needed)</span>
          </label>
          <Button type="button" onClick={() => void upload()} disabled={busy}>{busy ? "Uploading…" : "Upload image"}</Button>
        </>
      )}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </fieldset>
  );
}

/* ---------------------------------------------------------------- Claims */

function ClaimsList({ projectId, claims, beforeServer, afterServer }: { projectId: string; claims: Claim[]; beforeServer: () => Promise<void>; afterServer: () => Promise<void> }) {
  const [error, setError] = useState<string>();
  if (!claims.length) return null;
  async function confirm(c: Claim) {
    setError(undefined);
    try {
      await beforeServer();
      await api(`/projects/${projectId}/claims/${c.id}/confirm`, { method: "POST" }); // existing endpoint
      await afterServer();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <section id="flags" className={styles.flags} aria-label="Details to confirm">
      <h3 className={styles.subTitle}>Check these details</h3>
      <ul>
        {claims.map((cl) => (
          <li key={cl.id}>
            <span>{CLAIM_LABEL[cl.claimType] ?? cl.claimType}: “{cl.detectedText}” needs your confirmation</span>
            <button type="button" className={styles.textBtn} onClick={() => void confirm(cl)} aria-label={`Confirm ${cl.detectedText} is correct`}>Confirm</button>
          </li>
        ))}
      </ul>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}

/* ---------------------------------------------------------------- AI rework */

function ReworkBox({ projectId, sectionId, beforeServer, afterServer, onNotice }: {
  projectId: string; sectionId: string; beforeServer: () => Promise<void>; afterServer: () => Promise<void>; onNotice: (n: Notice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [suggestion, setSuggestion] = useState<Suggestion>();
  const [waiting, setWaiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  async function poll(id: string) {
    setWaiting(true);
    for (let i = 0; i < 45 && alive.current; i++) {
      await sleep(2000);
      try {
        const s = await api<Suggestion>(`/projects/${projectId}/ai/suggestions/${id}`);
        if (s.proposedJson || s.state !== "pending") { if (alive.current) { setSuggestion(s); setWaiting(false); } return; }
      } catch (e) { if (alive.current) { setError((e as Error).message); setWaiting(false); } return; }
    }
    if (alive.current) { setWaiting(false); setError("AI is taking longer than usual. Check back in a minute."); }
  }

  // Pick up a suggestion requested earlier (for example before a reload).
  useEffect(() => {
    api<Suggestion[]>(`/projects/${projectId}/ai/suggestions`)
      .then((list) => {
        const s = list.find((x) => x.sectionId === sectionId && x.state === "pending");
        if (s && alive.current) { setSuggestion(s); if (!s.proposedJson) void poll(s.id); }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function request(instruction: string) {
    setError(undefined); setBusy(true);
    try {
      await beforeServer();
      const s = await api<Suggestion>(`/projects/${projectId}/ai/sections/${sectionId}/rework`, { method: "POST", body: JSON.stringify({ instruction }) });
      setSuggestion(s); setOpen(false);
      void poll(s.id);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function decide(apply: boolean) {
    if (!suggestion) return;
    setBusy(true); setError(undefined);
    try {
      if (apply) await beforeServer();
      await api(`/projects/${projectId}/ai/suggestions/${suggestion.id}/${apply ? "apply" : "dismiss"}`, { method: "POST" });
      setSuggestion(undefined);
      if (apply) { await afterServer(); onNotice({ tone: "success", text: "Suggestion applied. Check any new flags before you publish." }); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const p = suggestion?.proposedJson;
  return (
    <section className={styles.rework} aria-label="Rework with AI">
      <button id="rework-btn" type="button" className={styles.aiBtn} aria-expanded={open} onClick={() => setOpen(!open)} disabled={waiting}>
        <img src="/icons/sparkles.svg" alt="" width={16} height={16} className={styles.invertIcon} /> Rework with AI
      </button>
      {open && (
        <form onSubmit={(e) => { e.preventDefault(); void request(text.trim() || QUICK_INSTRUCTIONS[0]!); }} className={styles.reworkForm}>
          <p className={styles.smallLabel}>How should AI rework this section?</p>
          <div className={styles.quick}>
            {QUICK_INSTRUCTIONS.map((q) => <button key={q} type="button" className="chip" aria-pressed={text === q} onClick={() => setText(q)}>{q}</button>)}
          </div>
          <label className={styles.srOnly} htmlFor="rework-instruction">Your own instruction</label>
          <input id="rework-instruction" className={styles.input} placeholder="Or describe the change, e.g. mention we deliver on Sundays" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" disabled={busy}>{busy ? "Asking…" : "Get suggestion"}</Button>
        </form>
      )}
      {waiting && <p className={styles.pending} role="status"><span className={styles.spinner} aria-hidden /> AI is writing a suggestion. Nothing changes until you apply it.</p>}
      {p && suggestion?.state === "pending" && !waiting && (
        <div className={styles.suggestion} aria-label="AI suggestion">
          <p className={styles.smallLabel}>Suggestion · “{suggestion.instruction}”</p>
          {p.heading && <strong>{p.heading}</strong>}
          {p.body && <p style={{ whiteSpace: "pre-line" }}>{p.body}</p>}
          {p.items && p.items.length > 0 && (
            <ul>{p.items.map((it, i) => <li key={i}>{it.title}{it.detail ? ` · ${it.detail}` : ""}{it.price ? ` · ${it.price}` : ""}</li>)}</ul>
          )}
          {p.cta?.label && <p className="muted">Button: {p.cta.label}</p>}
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
