"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { api, ApiError } from "@/lib/api";
import { initials, useWorkspace } from "@/lib/workspace";
import { Dialog, ErrorNote, SkeletonRows, errMsg } from "../_commerce/Dialog";
import ui from "../_commerce/ui.module.css";
import s from "./team.module.css";

type Member = { id: string; userId: string; firstName: string; lastName: string; email: string; role: "owner" | "member"; joinedAt: string };
type GrantRole = "owner" | "editor" | "publisher" | "reviewer" | "merchant_operator";
type Grant = { id: string; userId: string; role: GrantRole; financeAccess: boolean; user: { id: string; firstName: string; lastName: string; email: string } };

const ROLES: { id: Exclude<GrantRole, "owner">; label: string; desc: string }[] = [
  { id: "editor", label: "Editor", desc: "Edits the brief and pages and uses AI drafts. Can't publish." },
  { id: "publisher", label: "Publisher", desc: "Previews, shares previews, publishes, takes the site offline and manages domains." },
  { id: "reviewer", label: "Reviewer", desc: "Can view the project and previews. Read-only." },
  { id: "merchant_operator", label: "Store operator", desc: "Manages products, orders and fulfilment, and reads enquiries." },
];
const roleLabel = (r: GrantRole) => (r === "owner" ? "Owner" : ROLES.find((x) => x.id === r)?.label ?? r);
const fullName = (p: { firstName: string; lastName: string; email?: string }) => `${p.firstName} ${p.lastName}`.trim() || p.email || "Someone";

/** Explains the API's invite errors in plain words. */
function inviteMessage(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 403) return "Only the workspace owner can invite people. Ask them to add this person.";
    if (e.status === 404) return "There's no Krepton account with that email yet. Ask them to sign up first, then invite them again.";
  }
  return errMsg(e, "We couldn't send that invite.");
}

/** Team: workspace members and who can do what on the current project (KRE-COL-01, WS-01). */
export default function TeamPage() {
  return (
    <AppShell active="Team">
      <TeamContent />
    </AppShell>
  );
}

function TeamContent() {
  const { workspace, project, user, loading } = useWorkspace();
  const isOwner = workspace?.role === "owner";
  const [members, setMembers] = useState<Member[] | null>(null);
  const [membersError, setMembersError] = useState("");
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [grantsError, setGrantsError] = useState("");
  const [granting, setGranting] = useState<Member | "pick" | null>(null);
  const [revoking, setRevoking] = useState<Grant | null>(null);
  const [notice, setNotice] = useState("");

  const loadMembers = useCallback(async () => {
    setMembersError("");
    try { setMembers(await api<Member[]>("/workspaces/members")); }
    catch (e) { setMembersError(errMsg(e, "We couldn't load your team.")); setMembers([]); }
  }, []);
  const loadGrants = useCallback(async () => {
    if (!project) { setGrants([]); return; }
    setGrantsError("");
    try { setGrants(await api<Grant[]>(`/projects/${project.id}/roles`)); }
    catch (e) { setGrantsError(errMsg(e, "We couldn't load project access.")); setGrants([]); }
  }, [project]);

  useEffect(() => { if (!loading && workspace) void loadMembers(); }, [loading, workspace, loadMembers]);
  useEffect(() => { if (!loading) void loadGrants(); }, [loading, loadGrants]);

  const flash = (m: string) => { setNotice(m); setTimeout(() => setNotice(""), 4000); };
  const grantsFor = (userId: string) => (grants ?? []).filter((g) => g.userId === userId);

  return (
    <>
      <header className={s.pageHead}>
        <p className="eyebrow">Team</p>
        <h1>People and access</h1>
        <p className="muted">Invite people to {workspace?.name ?? "your workspace"}, then choose what each person can do on {project ? project.name : "each site"}.</p>
      </header>
      <ol className={s.flow} aria-label="How access works">
        <li><span className={s.flowNum} aria-hidden>1</span><span><strong>Invite</strong><span className={s.cardSub}> by email. They need a Krepton account.</span></span></li>
        <li><span className={s.flowNum} aria-hidden>2</span><span><strong>Give a role</strong><span className={s.cardSub}> on this site. People can hold more than one.</span></span></li>
        <li><span className={s.flowNum} aria-hidden>3</span><span><strong>Remove access</strong><span className={s.cardSub}> any time. The live site is never affected.</span></span></li>
      </ol>
      {notice && <div role="status" className={ui.successNote}>{notice}</div>}

      <section className={`card ${ui.tableCard}`} aria-labelledby="members-title">
        <div className={s.cardHead}>
          <div className={ui.titles}>
            <h3 id="members-title" className={s.cardTitle}>Workspace members</h3>
            <span className={s.cardSub}>Members can only open projects you give them access to.</span>
          </div>
        </div>
        {isOwner ? <InviteForm onInvited={(email) => { flash(`${email} added to the workspace. Now give them access to a project.`); void loadMembers(); }} />
          : !loading && <p className={s.cardSub} style={{ padding: "0 20px 16px" }}>Only the workspace owner can invite people or change access.</p>}
        {membersError && <div style={{ padding: "0 20px 16px" }}><ErrorNote onRetry={loadMembers}>{membersError}</ErrorNote></div>}
        {loading || members === null ? <SkeletonRows rows={3} /> : members.length === 0 ? (
          !membersError && <div className={ui.tableEmpty}><strong>No one here yet</strong><span className="muted">Invite someone by email to work on your sites with you.</span></div>
        ) : (
          <div className={ui.scroll}>
            <table className={`table ${ui.dataTable}`} style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Workspace role</th>
                  <th scope="col">{project ? `Access to ${project.name}` : "Project access"}</th>
                  <th scope="col">Joined</th>
                  {isOwner && project && <th scope="col"><span className={ui.srOnly}>Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const mine = grantsFor(m.userId);
                  return (
                    <tr key={m.id} style={{ cursor: "default" }}>
                      <td>
                        <div className={s.person}>
                          <span className={s.avatar} aria-hidden="true">{initials(fullName(m))}</span>
                          <span className={s.personText}>
                            <span className={ui.strong}>{fullName(m)}{m.userId === user?.id && <span className="muted"> (you)</span>}</span>
                            <span className={s.personEmail}>{m.email}</span>
                          </span>
                        </div>
                      </td>
                      <td>{m.role === "owner" ? <Badge tone="info">Owner</Badge> : <Badge tone="neutral">Member</Badge>}</td>
                      <td>
                        {m.role === "owner" ? <span className="muted">Everything</span> : mine.length ? (
                          <div className={s.chips}>{mine.map((g) => <Badge key={g.id} tone="success" >{g.financeAccess ? `${roleLabel(g.role)} + finance` : roleLabel(g.role)}</Badge>)}</div>
                        ) : <span className="muted">No access</span>}
                      </td>
                      <td>{new Date(m.joinedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
                      {isOwner && project && (
                        <td className={s.right}>
                          {m.role !== "owner" && <Button variant="plain" onClick={() => setGranting(m)} aria-label={`Give ${fullName(m)} access to ${project.name}`}>Give access</Button>}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={`card ${ui.tableCard}`} aria-labelledby="access-title">
        <div className={s.cardHead}>
          <div className={ui.titles}>
            <h3 id="access-title" className={s.cardTitle}>{project ? `Project access: ${project.name}` : "Project access"}</h3>
            <span className={s.cardSub}>Changes apply on their next click. Removing access never touches the live site.</span>
          </div>
          {isOwner && project && <div className={ui.headerActions}><Button variant="secondary" onClick={() => setGranting("pick")} disabled={!members?.some((m) => m.role !== "owner")}
            title={members?.some((m) => m.role !== "owner") ? undefined : "Invite someone to the workspace first"}>Give access</Button></div>}
        </div>
        {!project ? (
          <div className={ui.tableEmpty}><strong>No project yet</strong><span className="muted">Start a project, then choose who can work on it.</span><Link href="/welcome" className={ui.linkBtn}>Choose what to launch</Link></div>
        ) : grantsError ? (
          <div style={{ padding: "0 20px 16px" }}><ErrorNote onRetry={loadGrants}>{grantsError}</ErrorNote></div>
        ) : grants === null ? <SkeletonRows rows={2} /> : grants.length === 0 ? (
          <div className={ui.tableEmpty}><strong>Only owners can open {project.name}</strong><span className="muted">{isOwner ? "Give a member a role to let them help." : "Ask the workspace owner to give people access."}</span></div>
        ) : (
          <div className={ui.scroll}>
            <table className={`table ${ui.dataTable}`} style={{ minWidth: 600 }}>
              <thead><tr><th scope="col">Person</th><th scope="col">Role</th><th scope="col">Finance access</th>{isOwner && <th scope="col"><span className={ui.srOnly}>Actions</span></th>}</tr></thead>
              <tbody>
                {grants.map((g) => (
                  <tr key={g.id} style={{ cursor: "default" }}>
                    <td>
                      <div className={s.person}>
                        <span className={s.avatar} aria-hidden="true">{initials(fullName(g.user))}</span>
                        <span className={s.personText}><span className={ui.strong}>{fullName(g.user)}</span><span className={s.personEmail}>{g.user.email}</span></span>
                      </div>
                    </td>
                    <td>{roleLabel(g.role)}</td>
                    <td>{g.financeAccess || g.role === "owner" ? <Badge tone="success">Yes</Badge> : <Badge tone="neutral">No</Badge>}</td>
                    {isOwner && <td className={s.right}><Button variant="plain" className={ui.dangerBtn} onClick={() => setRevoking(g)} aria-label={`Remove ${fullName(g.user)}'s ${roleLabel(g.role)} access`}>Remove</Button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {granting && project && members && (
        <GrantDialog projectId={project.id} projectName={project.name} members={members.filter((m) => m.role !== "owner")} initial={granting === "pick" ? null : granting}
          onClose={() => setGranting(null)}
          onGranted={(name, role) => { setGranting(null); flash(`${name} is now ${role === "editor" ? "an" : "a"} ${roleLabel(role).toLowerCase()} on ${project.name}.`); void loadGrants(); }} />
      )}
      {revoking && project && (
        <RevokeDialog projectId={project.id} projectName={project.name} grant={revoking} onClose={() => setRevoking(null)}
          onRevoked={() => { flash(`${fullName(revoking.user)} no longer has ${roleLabel(revoking.role).toLowerCase()} access.`); setRevoking(null); void loadGrants(); }} />
      )}
    </>
  );
}

function InviteForm({ onInvited }: { onInvited: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setError("Enter an email address, like ama@example.com"); return; }
    setBusy(true); setError("");
    try {
      await api("/workspaces/members", { method: "POST", body: JSON.stringify({ email: v }) });
      setEmail("");
      onInvited(v);
    } catch (err) {
      setError(inviteMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={s.invite} onSubmit={submit} noValidate>
      <div className={s.inviteField}>
        <label htmlFor="invite-email" className={ui.srOnly}>Email address to invite</label>
        <input id="invite-email" className={s.input} type="email" placeholder="Invite by email, like ama@example.com" value={email} onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!error} aria-describedby="invite-help" autoComplete="off" />
        <span id="invite-help" className={s.helper} style={error ? { color: "var(--critical-text)" } : undefined} role={error ? "alert" : undefined}>
          {error || "They need a Krepton account with this email. We add them straight away."}
        </span>
      </div>
      <Button type="submit" disabled={busy}>{busy ? "Inviting…" : "Invite"}</Button>
    </form>
  );
}

function GrantDialog({ projectId, projectName, members, initial, onClose, onGranted }: {
  projectId: string; projectName: string; members: Member[]; initial: Member | null; onClose: () => void; onGranted: (name: string, role: GrantRole) => void;
}) {
  const [userId, setUserId] = useState(initial?.userId ?? members[0]?.userId ?? "");
  const [role, setRole] = useState<Exclude<GrantRole, "owner">>("editor");
  const [finance, setFinance] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const person = members.find((m) => m.userId === userId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!person) { setError("Choose a person."); return; }
    setBusy(true); setError("");
    try {
      await api(`/projects/${projectId}/roles`, { method: "POST", body: JSON.stringify({ userId, role, financeAccess: role === "merchant_operator" ? finance : false }) });
      onGranted(fullName(person), role);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 403 ? "Only the workspace owner can change who has access." : errMsg(err, "We couldn't give access."));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Dialog title={`Give access to ${projectName}`} description="People can have more than one role. Owners can always do everything." onClose={onClose}
        footer={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy || !person}>{busy ? "Saving…" : "Give access"}</Button></>}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <label className={ui.label}>
          Person
          <select className={ui.select} value={userId} onChange={(e) => setUserId(e.target.value)}>
            {members.map((m) => <option key={m.userId} value={m.userId}>{fullName(m)} ({m.email})</option>)}
          </select>
        </label>
        <fieldset className={s.roles}>
          <legend className={s.legend}>Role</legend>
          {ROLES.map((r) => (
            <label key={r.id} className={s.role}>
              <input type="radio" name="role" value={r.id} checked={role === r.id} onChange={() => setRole(r.id)} />
              <span className={s.roleText}><span className={ui.strong}>{r.label}</span><span className={s.roleDesc}>{r.desc}</span></span>
            </label>
          ))}
        </fieldset>
        {role === "merchant_operator" && (
          <label className={s.check}>
            <input type="checkbox" checked={finance} onChange={(e) => setFinance(e.target.checked)} />
            <span className={s.roleText}><span className={ui.strong}>Finance access</span><span className={s.roleDesc}>Can export payments and sales figures for bookkeeping.</span></span>
          </label>
        )}
      </Dialog>
    </form>
  );
}

function RevokeDialog({ projectId, projectName, grant, onClose, onRevoked }: { projectId: string; projectName: string; grant: Grant; onClose: () => void; onRevoked: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function revoke() {
    setBusy(true);
    try {
      await api(`/projects/${projectId}/roles/${grant.id}`, { method: "DELETE" });
      onRevoked();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 ? "Only the workspace owner can change who has access." : errMsg(e, "We couldn't remove this access."));
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Remove ${fullName(grant.user)}'s access?`} width={460} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={revoke} disabled={busy}>{busy ? "Removing…" : "Remove access"}</Button></>}>
      <p className="muted">They&apos;ll lose {roleLabel(grant.role).toLowerCase()} access to {projectName} on their next click. They stay in the workspace, and the live site isn&apos;t affected.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
    </Dialog>
  );
}
