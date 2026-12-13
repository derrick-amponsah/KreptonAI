"use client";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { openShortcuts } from "@/components/Shortcuts";
import { ThemePicker } from "@/components/ThemePicker";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace";
import s from "./settings.module.css";

const TABS = [["profile", "Profile"], ["email", "Email"], ["password", "Password"], ["sessions", "Sessions"], ["appearance", "Appearance"], ["workspace", "Workspace"]] as const;
type TabId = (typeof TABS)[number][0];

/** Settings (sidebar "Settings"): profile, password, email confirmation, signed-in devices, workspace. Not a Figma frame; built in the same style. */
export default function SettingsPage() {
  return (
    <AppShell active="Settings" width={1000}>
      <SettingsContent />
    </AppShell>
  );
}

type SessionRow = { id: string; userAgent: string | null; rememberMe: boolean; createdAt: string; lastSeenAt: string; current: boolean };

function describeDevice(ua: string | null) {
  if (!ua) return "Unknown browser";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="card stack" style={{ gap: 18 }} aria-label={title}>
      <div className={s.panelHead}><h2>{title}</h2>{description && <p className="muted">{description}</p>}</div>
      {children}
    </section>
  );
}

function SettingsContent() {
  const { user, workspace, refresh, loading } = useWorkspace();
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string }>();
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string }>();
  const [verifyMsg, setVerifyMsg] = useState<string>();
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [sessionsError, setSessionsError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [tab, setTab] = useState<TabId>("profile");

  const loadSessions = () => api<SessionRow[]>("/auth/sessions").then(setSessions).catch((e) => setSessionsError((e as Error).message));
  useEffect(() => { void loadSessions(); }, []);

  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy("profile");
    try {
      await api("/auth/me", { method: "PATCH", body: JSON.stringify({ firstName: f.get("firstName"), lastName: f.get("lastName"), phoneCountryCode: "+233", phoneNumber: f.get("phone") ?? "" }) });
      await refresh();
      setProfileMsg({ ok: true, text: "Saved." });
    } catch (err) {
      setProfileMsg({ ok: false, text: (err as Error).message });
    } finally { setBusy(undefined); }
  }

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (f.get("newPassword") !== f.get("confirm")) return setPwMsg({ ok: false, text: "The new passwords don’t match." });
    setBusy("password");
    try {
      await api("/auth/password", { method: "POST", body: JSON.stringify({ currentPassword: f.get("currentPassword"), newPassword: f.get("newPassword") }) });
      form.reset();
      setPwMsg({ ok: true, text: "Password changed. Your other devices have been signed out." });
      void loadSessions();
    } catch (err) {
      setPwMsg({ ok: false, text: (err as Error).message });
    } finally { setBusy(undefined); }
  }

  if (loading && !user) return <div className="skeleton" style={{ height: 320 }} aria-label="Loading settings" />;

  const phoneLocal = user?.phone?.replace(/^\+233\s*/, "0") ?? "";
  const show = (id: TabId) => tab === id;
  return (
    <>
      <header className={s.head}><p className="eyebrow">Settings</p><h1>Account and workspace</h1><p className="muted">Your details, security and how Krepton looks for you.</p></header>

      <div className={s.layout}>
        <nav className={s.nav} aria-label="Settings sections">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" className={s.navBtn} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
        <div className={s.panel}>

      {show("profile") && <Section title="Your profile" description="Your name appears on audit history and to people you invite.">
        <form onSubmit={saveProfile} className="stack" style={{ gap: 14 }} key={user?.id}>
          <div className={s.two}>
            <Field label="First name" name="firstName" defaultValue={user?.firstName} required autoComplete="given-name" />
            <Field label="Last name" name="lastName" defaultValue={user?.lastName} required autoComplete="family-name" />
          </div>
          <Field label="Phone number (Ghana, +233)" name="phone" type="tel" defaultValue={phoneLocal} placeholder="024 555 0123" autoComplete="tel-national" helper="Optional. Used for account alerts." />
          <div className="row">
            <Button type="submit" disabled={busy === "profile"}>{busy === "profile" ? "Saving…" : "Save profile"}</Button>
            {profileMsg && <span role="status" className={profileMsg.ok ? s.msgOk : s.msgBad}>{profileMsg.text}</span>}
          </div>
        </form>
      </Section>}

      {show("email") && <Section title="Email" description="We send enquiries, order alerts and password resets here.">
        <div className="row" style={{ flexWrap: "wrap" }}>
          <strong style={{ fontWeight: 500 }}>{user?.email}</strong>
          <Badge tone={user?.emailVerified ? "success" : "warning"}>{user?.emailVerified ? "Confirmed" : "Not confirmed"}</Badge>
          <div className="spacer" />
          {!user?.emailVerified && (
            <Button variant="secondary" onClick={() => api("/auth/verify-email/resend", { method: "POST" }).then(() => setVerifyMsg("Link sent. Check your inbox.")).catch((e) => setVerifyMsg((e as Error).message))}>
              Send confirmation link
            </Button>
          )}
        </div>
        {verifyMsg && <p role="status" className="muted">{verifyMsg}</p>}
      </Section>}

      {show("password") && <Section title="Password" description="Use at least 10 characters. Changing it signs you out everywhere else.">
        <form onSubmit={changePassword} className="stack" style={{ gap: 14 }}>
          <Field label="Current password" name="currentPassword" type="password" required autoComplete="current-password" />
          <div className={s.two}>
            <Field label="New password" name="newPassword" type="password" minLength={10} required autoComplete="new-password" />
            <Field label="Confirm new password" name="confirm" type="password" minLength={10} required autoComplete="new-password" />
          </div>
          <div className="row">
            <Button type="submit" disabled={busy === "password"}>{busy === "password" ? "Changing…" : "Change password"}</Button>
            {pwMsg && <span role="status" className={pwMsg.ok ? s.msgOk : s.msgBad}>{pwMsg.text}</span>}
          </div>
        </form>
      </Section>}

      {show("sessions") && <Section title="Where you’re signed in" description="Sign out of browsers you don’t recognise.">
        {sessionsError && <p role="alert" style={{ color: "var(--critical-text)" }}>{sessionsError}</p>}
        {!sessions && !sessionsError && <div className="skeleton" style={{ height: 88 }} />}
        {sessions && (
          <ul className={s.sessions}>
            {sessions.map((x) => (
              <li key={x.id} className={s.session}>
                <div>
                  <strong style={{ fontWeight: 500 }}>{describeDevice(x.userAgent)}</strong>
                  <div className={s.small}>Signed in {when(x.createdAt)} · last active {when(x.lastSeenAt)}{x.rememberMe ? " · kept signed in" : ""}</div>
                </div>
                <div className="spacer" />
                {x.current && <Badge tone="info">This browser</Badge>}
              </li>
            ))}
          </ul>
        )}
        {sessions && sessions.length > 1 && (
          <div>
            <Button variant="secondary" disabled={busy === "sessions"} onClick={async () => {
              setBusy("sessions");
              await api("/auth/sessions/revoke-others", { method: "POST" }).catch(() => undefined);
              await loadSessions();
              setBusy(undefined);
            }}>Sign out of all other browsers</Button>
          </div>
        )}
      </Section>}

      {show("appearance") && <Section title="Appearance" description="Choose light or dark, or follow your device’s setting. This is saved in this browser.">
        <ThemePicker />
        <p className="muted">
          Tip: press <kbd>Shift</kbd> <kbd>D</kbd> for dark, <kbd>Shift</kbd> <kbd>L</kbd> for light, or{" "}
          <button type="button" className={s.inlineLink} onClick={openShortcuts}>see all keyboard shortcuts</button>.
        </p>
      </Section>}

      {show("workspace") && <Section title="Workspace" description="The business or agency account your sites belong to.">
        <div className="row" style={{ flexWrap: "wrap" }}>
          <strong style={{ fontWeight: 500 }}>{workspace?.name}</strong>
          <Badge tone="neutral">{workspace?.role === "owner" ? "You’re the owner" : "Member"}</Badge>
        </div>
        <p className="muted">Invite people and give them roles on each site from <a href="/team">Team</a>.</p>
      </Section>}
        </div>
      </div>
    </>
  );
}
