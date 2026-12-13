"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Accessible modal with the indigo scrim used by "Welcome" and "Your site is live". */
export function Modal({ label, children, width = 680 }: { label: string; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div style={{ position: "fixed", inset: 0, background: "var(--scrim)", display: "grid", placeItems: "center", zIndex: 40 }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className="card rise"
        style={{ width, maxWidth: "calc(100vw - 32px)", padding: "28px 32px 24px", boxShadow: "var(--shadow-overlay)", display: "grid", gap: 20 }}>
        {children}
      </div>
    </div>
  );
}
