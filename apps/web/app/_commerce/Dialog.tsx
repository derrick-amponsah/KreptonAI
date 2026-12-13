"use client";
import { useEffect, type ReactNode } from "react";
import { Modal } from "@/components/Modal";
import ui from "./ui.module.css";

/** The shared Modal plus a title, close button, Escape to close and a scrollable body. */
export function Dialog({ title, description, onClose, children, footer, width = 560 }: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <Modal label={title} width={width}>
      <div className={ui.dialogHead}>
        <div className={ui.dialogTitles}>
          <h3>{title}</h3>
          {description && <p className="muted">{description}</p>}
        </div>
        <button type="button" className={ui.iconBtn} onClick={onClose} aria-label="Close">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className={ui.dialogBody}>{children}</div>
      {footer && <div className={ui.dialogFoot}>{footer}</div>}
    </Modal>
  );
}

/** Shown when there's no project yet, or the project isn't the right kind for this screen. */
export function GateCard({ icon, title, body, action }: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <section className={`card ${ui.empty}`}>
      <div className={ui.illustration}><img src={icon} alt="" width={44} height={44} /></div>
      <h3>{title}</h3>
      <p className={`muted ${ui.emptyText}`}>{body}</p>
      {action && <div className={ui.emptyActions}>{action}</div>}
    </section>
  );
}

export function ErrorNote({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className={ui.errorNote}>
      <span>{children}</span>
      {onRetry && <button type="button" className={ui.linkBtn} onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className={ui.skeletonRows} aria-label="Loading" role="status">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ height: 20 }} />)}
    </div>
  );
}

/** Message for API errors: the API already writes user-facing sentences. */
export function errMsg(e: unknown, fallback = "Something went wrong. Try again.") {
  return e instanceof Error && e.message ? e.message : fallback;
}
