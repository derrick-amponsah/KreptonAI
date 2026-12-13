"use client";
import { useEffect, useState } from "react";
import { Button } from "./Button";

export interface Tip {
  targetId: string;
  title: string;
  body: string;
}

/**
 * Figma "Coach mark" walkthrough: one idea per step, a step count, Back/Next and a close button.
 * Dismissal is remembered per user in localStorage.
 */
export function CoachMarks({ tips, storageKey }: { tips: Tip[]; storageKey: string }) {
  const [i, setI] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try { setHidden(localStorage.getItem(storageKey) === "done"); } catch { setHidden(false); }
  }, [storageKey]);

  useEffect(() => {
    const el = document.getElementById(tips[i]?.targetId);
    if (!el) return setPos(null);
    const r = el.getBoundingClientRect();
    setPos({ top: r.bottom + window.scrollY + 14, left: Math.max(16, r.left + window.scrollX - 16) });
  }, [i, tips]);

  const close = () => { setHidden(true); try { localStorage.setItem(storageKey, "done"); } catch {} };
  if (hidden || !pos || !tips[i]) return null;
  return (
    <div role="dialog" aria-label={tips[i].title} className="rise"
      style={{ position: "absolute", top: pos.top, left: pos.left, width: 320, background: "var(--bg-inverse)", color: "#fff", borderRadius: 12, padding: 16, boxShadow: "var(--shadow-overlay)", zIndex: 50, display: "grid", gap: 10 }}>
      <div className="row"><span style={{ fontSize: 12, opacity: .75 }}>Step {i + 1} of {tips.length}</span><div className="spacer" /><button aria-label="Close tips" onClick={close} style={{ background: "none", border: 0, color: "#fff", cursor: "pointer" }}>✕</button></div>
      <strong style={{ fontSize: 15 }}>{tips[i].title}</strong>
      <p style={{ opacity: .85 }}>{tips[i].body}</p>
      <div className="row">
        <div className="spacer" />
        {i > 0 && <Button variant="plain" style={{ color: "#fff" }} onClick={() => setI(i - 1)}>Back</Button>}
        <Button onClick={() => (i + 1 < tips.length ? setI(i + 1) : close())}>{i + 1 < tips.length ? "Next" : "Done"}</Button>
      </div>
    </div>
  );
}
