"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { useWorkspace, WorkspaceProvider } from "@/lib/workspace";
import { Sidebar, type NavLabel } from "./Sidebar";
import { TopBar } from "./TopBar";
import { Shortcuts } from "./Shortcuts";

const SIDEBAR_KEY = "krepton.sidebar";

/** Remembered sidebar state; read after mount so the server render and first client render match. */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { try { setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "collapsed"); } catch { /* ignore */ } }, []);
  const toggle = useCallback(() => setCollapsed((c) => {
    try { localStorage.setItem(SIDEBAR_KEY, c ? "open" : "collapsed"); } catch { /* ignore */ }
    return !c;
  }), []);
  return [collapsed, toggle] as const;
}

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  return online;
}

const focusSearch = () => document.querySelector<HTMLInputElement>(".topbar-search input")?.focus();

/** Layout used by every workspace screen in the Figma file: Top bar, Sidebar and a centred main column. */
export function AppShell({ active, children, width = 1000 }: { active?: NavLabel; children: ReactNode; width?: number }) {
  return (
    <WorkspaceProvider>
      <Frame active={active} width={width}>{children}</Frame>
    </WorkspaceProvider>
  );
}

function Frame({ active, width, children }: { active?: NavLabel; width: number; children: ReactNode }) {
  const { setup, unreadEnquiries, toShip, loading, user, project, failed, refresh } = useWorkspace();
  const done = setup.filter((s) => s.done).length;
  const [resent, setResent] = useState<string>();
  const [collapsed, toggleSidebar] = useCollapsed();
  const online = useOnline();

  // The tab shows the screen and, when there are new enquiries, how many: "(3) Inbox · Krepton AI".
  useEffect(() => {
    document.title = `${unreadEnquiries > 0 ? `(${unreadEnquiries}) ` : ""}${active ? `${active} · ` : ""}Krepton AI`;
  }, [active, unreadEnquiries]);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main" className="skip-link">Skip to content</a>
      <TopBar />
      {failed && (
        <div role="alert" style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "center", flexWrap: "wrap", padding: "8px 16px", background: "var(--critical-bg)", color: "var(--critical-text)", fontWeight: 500, borderBottom: "1px solid var(--border)" }}>
          We couldn’t load your account details.
          <button type="button" className="menu-item" style={{ width: "auto", padding: "2px 8px", color: "var(--critical-text)", textDecoration: "underline" }} onClick={() => void refresh()}>Try again</button>
        </div>
      )}
      {!online && (
        <div role="status" style={{ padding: "8px 16px", textAlign: "center", background: "var(--warning-bg)", color: "var(--warning-text)", fontWeight: 500, borderBottom: "1px solid var(--border)" }}>
          You’re offline. Changes you make won’t be saved until your connection is back.
        </div>
      )}
      <div className="shell-body" style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <Sidebar active={active} setup={{ done, total: setup.length }} inboxCount={unreadEnquiries} toShip={toShip} collapsed={collapsed} onToggle={toggleSidebar}
          site={project ? { id: project.id, name: project.name, status: project.status, type: project.type } : null} />
        <main id="main" tabIndex={-1} style={{ flex: 1, minWidth: 0, padding: "28px 32px 48px", outline: "none" }} aria-busy={loading}>
          <div className="stack" style={{ maxWidth: width, margin: "0 auto" }}>
      {user && !user.emailVerified && (
              <div role="status" style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "center", flexWrap: "wrap", padding: "8px 16px", margin: "0 auto", maxWidth: width, background: "var(--info-bg)", color: "var(--info-text)", fontWeight: 500, borderRadius: "var(--radius-md)" }}>
                {resent ?? `Confirm your email (${user.email}) so you get enquiry and order alerts.`}
                {!resent && (
                  <button type="button" className="menu-item" style={{ width: "auto", padding: "2px 8px", color: "var(--text-link)", textDecoration: "underline" }}
                    onClick={() => api("/auth/verify-email/resend", { method: "POST" }).then(() => setResent("We’ve sent a new link. Check your inbox.")).catch((e) => setResent((e as Error).message))}>
                    Send the link again
                  </button>
                )}
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
      <Shortcuts onToggleSidebar={toggleSidebar} onSearch={focusSearch} />
    </div>
  );
}
