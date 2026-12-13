"use client";
import { useState } from "react";
import type { SectionContent } from "./site";
import styles from "./SitePreview.module.css";

export type PreviewPage = { id: string; title: string; slug?: string; sections: { id: string; kind: string; contentJson: SectionContent }[] };
export type Device = "phone" | "desktop";

/** Phone / Desktop switch. */
export function DeviceToggle({ device, onChange }: { device: Device; onChange: (d: Device) => void }) {
  return (
    <div className={styles.toggle} role="group" aria-label="Preview size">
      <button type="button" aria-pressed={device === "phone"} onClick={() => onChange("phone")}>Phone</button>
      <button type="button" aria-pressed={device === "desktop"} onClick={() => onChange("desktop")}>Desktop</button>
    </div>
  );
}

/** Read-only rendering of draft pages inside a phone (390px) or full-width frame. */
export function SitePreview({ pages, name, device }: { pages: PreviewPage[]; name: string; device: Device }) {
  const [index, setIndex] = useState(0);
  const page = pages[Math.min(index, pages.length - 1)];
  return (
    <div className={styles.stage}>
      <div className={styles.frame} data-device={device}>
        <div className={styles.site}>
          <div className={styles.nav}>
            <span className={styles.brand}>{name}</span>
            {pages.length > 1 && (
              <nav aria-label="Pages" className={styles.pages}>
                {pages.map((p, i) => (
                  <button key={p.id} type="button" aria-current={i === index ? "page" : undefined} onClick={() => setIndex(i)}>{p.title}</button>
                ))}
              </nav>
            )}
          </div>
          {!page || page.sections.length === 0 ? (
            <p className={styles.empty}>No pages yet. Generate a draft in the editor to see it here.</p>
          ) : page.sections.map((s) => {
            const c = s.contentJson ?? {};
            return (
              <section key={s.id} className={styles.section} data-kind={s.kind}>
                {c.heading && <h3 className={s.kind === "hero" ? styles.hero : styles.heading}>{c.heading}</h3>}
                {c.body && <p className={styles.body}>{c.body}</p>}
                {c.items && c.items.length > 0 && (
                  <ul className={styles.items}>
                    {c.items.map((it, i) => (
                      <li key={i}>
                        <strong>{it.title}</strong>
                        {it.price && <span className={styles.price}> · {it.price}</span>}
                        {it.detail && <span className={styles.detail}>{it.detail}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {c.cta?.label && <span className={styles.cta}>{c.cta.label}</span>}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
