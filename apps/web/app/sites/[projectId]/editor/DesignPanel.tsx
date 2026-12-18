"use client";
import type { ReactNode } from "react";
import {
  ACCENTS, BUTTONS, FONTS, HEADERS, PRESETS, RADII, SPACINGS, SURFACES, WIDTHS, applyPreset, themeVars,
  type ButtonKey, type FontKey, type HeaderKey, type RadiusKey, type SiteTheme, type SpacingKey, type SurfaceKey, type WidthKey,
} from "../../_shared/theme";
import styles from "./editor.module.css";

export type ThemeSaveState = "idle" | "saving" | "saved" | "error";

/** Site-wide design: a ready-made theme to start from, then colours, fonts and shape to adjust. */
export function DesignPanel({ theme, state, onChange }: { theme: SiteTheme; state: ThemeSaveState; onChange: (t: SiteTheme) => void }) {
  const set = (patch: Partial<SiteTheme>) => onChange({ ...theme, ...patch, preset: "custom" });
  const current = PRESETS.find((p) => p.id === theme.preset);

  return (
    <div className={styles.panelBody}>
      <h2 className={styles.panelTitle}>Design</h2>
      <p className="muted" style={{ fontSize: 13, margin: 0 }} role="status" aria-live="polite">
        {state === "saving" ? "Saving your design…" : state === "error" ? "We couldn't save your design. Try again." : state === "saved" ? "Saved. Visitors see it once you publish." : "These choices apply to every page of your site."}
      </p>

      <fieldset className={styles.fieldset}>
        <legend>Theme</legend>
        <div className={styles.presetGrid} role="radiogroup" aria-label="Theme">
          {PRESETS.map((p) => (
            <label key={p.id} className={styles.presetCard} data-on={theme.preset === p.id || undefined}>
              <input type="radio" name="theme-preset" checked={theme.preset === p.id} onChange={() => onChange(applyPreset(p.id))} />
              <span className={styles.presetSample} style={themeVars({ preset: p.id, ...p.look }) as React.CSSProperties}>
                <b>Aa</b><i />
              </span>
              <span className={styles.presetName}>{p.label}</span>
              <span className={styles.hint}>{p.note}</span>
            </label>
          ))}
        </div>
        {theme.preset === "custom" && <p className={styles.hint}>Custom design. Pick a theme above to start again from a ready-made one.</p>}
        {current && <p className={styles.hint}>{current.label}: {current.note}. Change anything below to make it your own.</p>}
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Colours</legend>
        <div className={styles.field}>
          <span>Main colour</span>
          <div className={styles.swatchRow} role="radiogroup" aria-label="Main colour">
            {ACCENTS.map((c) => (
              <label key={c} className={styles.dot} style={{ background: c }} title={c} data-on={theme.accent.toUpperCase() === c || undefined}>
                <input type="radio" name="accent" checked={theme.accent.toUpperCase() === c} onChange={() => set({ accent: c })} aria-label={`Main colour ${c}`} />
              </label>
            ))}
          </div>
          <label className={styles.customColour}>
            <span>Or pick your own</span>
            <input type="color" value={theme.accent} onChange={(e) => set({ accent: e.target.value.toUpperCase() })} aria-label="Custom main colour" />
            <code>{theme.accent}</code>
          </label>
        </div>
        <div className={styles.field}>
          <span>Page background</span>
          <div className={styles.swatchRow} role="radiogroup" aria-label="Page background">
            {(Object.keys(SURFACES) as SurfaceKey[]).map((k) => (
              <label key={k} className={styles.surfaceChip} style={{ background: SURFACES[k].bg, color: SURFACES[k].text }} data-on={theme.surface === k || undefined}>
                <input type="radio" name="surface" checked={theme.surface === k} onChange={() => set({ surface: k })} aria-label={SURFACES[k].label} />
                <span>{SURFACES[k].label}</span>
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Fonts</legend>
        <FontSelect label="Headings" value={theme.headingFont} onChange={(v) => set({ headingFont: v })} />
        <FontSelect label="Body text" value={theme.font} onChange={(v) => set({ font: v })} />
        <p className={styles.hint}>These fonts are already on visitors&apos; devices, so your site loads fast and doesn&apos;t send visitors to other companies.</p>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Shape and layout</legend>
        <Choice<RadiusKey> label="Corners" value={theme.radius} cols={4} options={(Object.keys(RADII) as RadiusKey[]).map((k) => [k, RADII[k].label])} onChange={(v) => set({ radius: v })} />
        <Choice<ButtonKey> label="Buttons" value={theme.button} cols={3} options={(Object.keys(BUTTONS) as ButtonKey[]).map((k) => [k, BUTTONS[k]])} onChange={(v) => set({ button: v })} />
        <Choice<SpacingKey> label="Spacing between sections" value={theme.spacing} cols={3} options={(Object.keys(SPACINGS) as SpacingKey[]).map((k) => [k, SPACINGS[k].label])} onChange={(v) => set({ spacing: v })} />
        <Choice<WidthKey> label="Content width" value={theme.width} cols={3} options={(Object.keys(WIDTHS) as WidthKey[]).map((k) => [k, WIDTHS[k].label])} onChange={(v) => set({ width: v })} />
        <Choice<HeaderKey> label="Top bar" value={theme.header} cols={3} options={(Object.keys(HEADERS) as HeaderKey[]).map((k) => [k, HEADERS[k]])} onChange={(v) => set({ header: v })} />
      </fieldset>

      <button type="button" className={styles.textBtn} onClick={() => onChange(applyPreset("classic"))}>Reset to Classic</button>
    </div>
  );
}

function FontSelect({ label, value, onChange }: { label: string; value: FontKey; onChange: (v: FontKey) => void }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <select className={styles.input} value={value} onChange={(e) => onChange(e.target.value as FontKey)} style={{ fontFamily: FONTS[value].stack }}>
        {(Object.keys(FONTS) as FontKey[]).map((k) => <option key={k} value={k} style={{ fontFamily: FONTS[k].stack }}>{FONTS[k].label}</option>)}
      </select>
    </label>
  );
}

function Choice<T extends string>({ label, value, options, cols, onChange }: { label: ReactNode; value: T; options: [T, string][]; cols: number; onChange: (v: T) => void }) {
  const name = `design-${String(label).replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div role="radiogroup" aria-label={String(label)} className={styles.field}>
      <span>{label}</span>
      <div className={styles.segmented} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {options.map(([k, text]) => (
          <label key={k}>
            <input type="radio" name={name} checked={value === k} onChange={() => onChange(k)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
