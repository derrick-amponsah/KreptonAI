import { Injectable } from "@nestjs/common";
import { systemDb } from "@krepton/db";
import { Conflict, DomainError } from "@krepton/shared";
import { checkPassword, hashPassword } from "../../common/password";
import { QueueService } from "../../common/queue.service";
import { createSession, hashSecret, newSecret, resolveSession, revokeAllSessions } from "../../common/sessions";
import { env } from "../../config/env";
import { LEGAL_VERSIONS, type ProfileInput, type SignInInput, type SignUpInput } from "./auth.schemas";

const RESET_TTL_MS = 60 * 60 * 1000; // password reset links work for 1 hour
const VERIFY_TTL_MS = 3 * 24 * 60 * 60 * 1000; // email verification links work for 3 days
const MAX_TOKEN_ATTEMPTS = 5;
// Compared against when the email is unknown, so response time doesn't reveal which emails have accounts.
const DUMMY_HASH = hashPassword("not-a-real-password-for-timing");

type Client = { userAgent?: string; ip?: string };

export function displayName(u: { firstName: string; lastName: string }) {
  return `${u.firstName} ${u.lastName}`.trim();
}

@Injectable()
export class AuthService {
  constructor(private readonly queues: QueueService) {}

  /**
   * Creates the user, their password identity, terms acceptance, first workspace and owner membership
   * in one transaction (AUTH-01, WS-01), then signs them in and emails a verification link.
   */
  async signUp(i: SignUpInput, client: Client) {
    const exists = await systemDb.user.findUnique({ where: { email: i.email } });
    if (exists) throw new Conflict("An account with that email already exists. Sign in instead.");
    const ipHash = client.ip ? hashSecret(`ip:${client.ip}`) : undefined;
    // Hash before the transaction opens: it is slow on a busy machine and must not eat into the transaction's time limit.
    const passwordHash = hashPassword(i.password);
    const { user, workspaceId } = await systemDb.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: i.email, firstName: i.firstName, lastName: i.lastName, passwordHash,
          phoneCountryCode: i.phoneNumber ? i.phoneCountryCode : null, phoneNumber: i.phoneNumber ?? null,
          identities: { create: { provider: "password", providerUserId: i.email, emailAtProvider: i.email } },
          termsAcceptances: { create: [{ document: "terms", version: LEGAL_VERSIONS.terms, ipHash }, { document: "privacy", version: LEGAL_VERSIONS.privacy, ipHash }] },
          lastSignInAt: new Date(),
        },
      });
      const ws = await tx.workspace.create({ data: { name: i.businessName ?? `${i.firstName}’s business`, ownerUserId: user.id } });
      await tx.workspaceMember.create({ data: { workspaceId: ws.id, userId: user.id, role: "owner" } });
      return { user, workspaceId: ws.id };
    }, { maxWait: 15_000, timeout: 30_000 });
    await this.sendVerification(user.id, user.email).catch(() => undefined); // never block sign-up on email
    const session = await createSession(user.id, { rememberMe: true, ...client });
    return { session, userId: user.id, workspaceId };
  }

  async signIn(i: SignInInput, client: Client) {
    const user = await systemDb.user.findUnique({ where: { email: i.email } });
    const ok = checkPassword(i.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.passwordHash || !ok) {
      throw new DomainError("bad_credentials", "That email and password don't match. Try again.", 401);
    }
    if (user.status !== "active") throw new DomainError("suspended", "This account is suspended. Contact Krepton support.", 403);
    await systemDb.$transaction([
      systemDb.user.update({ where: { id: user.id }, data: { lastSignInAt: new Date() } }),
      systemDb.userIdentity.updateMany({ where: { userId: user.id, provider: "password" }, data: { lastUsedAt: new Date() } }),
    ]);
    const session = await createSession(user.id, { rememberMe: i.rememberMe, ...client });
    const workspaces = await this.workspaces(user.id);
    return { session, userId: user.id, workspaces };
  }

  async me(token: string | undefined) {
    const s = await resolveSession(token);
    const user = s && (await systemDb.user.findUnique({ where: { id: s.userId } }));
    if (!user) throw new DomainError("signed_out", "Your session ended. Sign in again.", 401);
    return {
      user: {
        id: user.id, firstName: user.firstName, lastName: user.lastName, name: displayName(user), email: user.email,
        phone: user.phoneNumber ? `${user.phoneCountryCode ?? ""} ${user.phoneNumber}`.trim() : null,
        emailVerified: !!user.emailVerifiedAt,
      },
      workspaces: await this.workspaces(user.id),
    };
  }

  /** Always answers the same way, so it can't be used to find out who has an account. */
  async requestPasswordReset(email: string) {
    const user = await systemDb.user.findUnique({ where: { email } });
    if (user && user.status === "active") {
      const token = await this.issueToken(user.id, "password_reset", user.email, RESET_TTL_MS);
      await this.email(user.email, "Reset your Krepton AI password",
        `Hi ${user.firstName},\n\nSomeone asked to reset the password for your Krepton AI account. If it was you, choose a new password here (the link works for 1 hour):\n\n${env.WEB_PUBLIC_URL}/reset-password?token=${token}\n\nIf it wasn't you, you can ignore this email.`);
    }
    return { ok: true, message: "If an account uses that email, we’ve sent a link to reset the password." };
  }

  async resetPassword(token: string, password: string) {
    const t = await this.useToken(token, "password_reset");
    await systemDb.$transaction([
      systemDb.user.update({ where: { id: t.userId }, data: { passwordHash: hashPassword(password) } }),
      systemDb.userIdentity.upsert({
        where: { provider_providerUserId: { provider: "password", providerUserId: t.sentTo } },
        update: {},
        create: { userId: t.userId, provider: "password", providerUserId: t.sentTo, emailAtProvider: t.sentTo },
      }),
    ]);
    await revokeAllSessions(t.userId); // sign out every other device
    return { ok: true };
  }

  async verifyEmail(token: string) {
    const t = await this.useToken(token, "email_verify");
    await systemDb.user.update({ where: { id: t.userId }, data: { emailVerifiedAt: new Date() } });
    return { ok: true };
  }

  async resendVerification(sessionToken: string | undefined) {
    const s = await resolveSession(sessionToken);
    const user = s && (await systemDb.user.findUnique({ where: { id: s.userId } }));
    if (!user) throw new DomainError("signed_out", "Your session ended. Sign in again.", 401);
    if (!user.emailVerifiedAt) await this.sendVerification(user.id, user.email);
    return { ok: true };
  }

  async updateProfile(token: string | undefined, i: ProfileInput) {
    const userId = await this.requireUser(token);
    const before = await systemDb.user.findUniqueOrThrow({ where: { id: userId } });
    const phoneNumber = i.phoneNumber || null;
    const phoneCountryCode = phoneNumber ? i.phoneCountryCode : null;
    const phoneChanged = phoneNumber !== before.phoneNumber || phoneCountryCode !== before.phoneCountryCode;
    await systemDb.user.update({
      where: { id: userId },
      // A new or removed number has to be verified again.
      data: { firstName: i.firstName, lastName: i.lastName, phoneCountryCode, phoneNumber, ...(phoneChanged ? { phoneVerifiedAt: null } : {}) },
    });
    return this.me(token);
  }

  /** Changes the password and signs out every other device, keeping this one. */
  async changePassword(token: string | undefined, currentPassword: string, newPassword: string) {
    const s = await resolveSession(token);
    const user = s && (await systemDb.user.findUnique({ where: { id: s.userId } }));
    if (!s || !user) throw new DomainError("signed_out", "Your session ended. Sign in again.", 401);
    if (!user.passwordHash || !checkPassword(currentPassword, user.passwordHash)) {
      throw new DomainError("bad_credentials", "Your current password isn’t right.", 400);
    }
    await systemDb.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(newPassword) } });
    await systemDb.session.updateMany({ where: { userId: user.id, revokedAt: null, NOT: { id: s.sessionId } }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  async listSessions(token: string | undefined) {
    const s = await resolveSession(token);
    if (!s) throw new DomainError("signed_out", "Your session ended. Sign in again.", 401);
    const rows = await systemDb.session.findMany({
      where: { userId: s.userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, userAgent: true, rememberMe: true, createdAt: true, lastSeenAt: true, expiresAt: true },
    });
    return rows.map((r) => ({ ...r, current: r.id === s.sessionId }));
  }

  async revokeOtherSessions(token: string | undefined) {
    const s = await resolveSession(token);
    if (!s) throw new DomainError("signed_out", "Your session ended. Sign in again.", 401);
    const r = await systemDb.session.updateMany({ where: { userId: s.userId, revokedAt: null, NOT: { id: s.sessionId } }, data: { revokedAt: new Date() } });
    return { revoked: r.count };
  }

  private async requireUser(token: string | undefined) {
    const s = await resolveSession(token);
    if (!s) throw new DomainError("signed_out", "Your session ended. Sign in again.", 401);
    return s.userId;
  }

  private async sendVerification(userId: string, email: string) {
    const token = await this.issueToken(userId, "email_verify", email, VERIFY_TTL_MS);
    await this.email(email, "Confirm your email for Krepton AI",
      `Welcome to Krepton AI!\n\nConfirm your email address so we can send you enquiries and order alerts:\n\n${env.WEB_PUBLIC_URL}/verify-email?token=${token}\n\nThe link works for 3 days.`);
  }

  private async issueToken(userId: string, purpose: "email_verify" | "password_reset", sentTo: string, ttl: number) {
    // One live token per purpose: issuing a new one retires the old ones.
    await systemDb.verificationToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } });
    const token = newSecret();
    await systemDb.verificationToken.create({ data: { userId, purpose, tokenHash: hashSecret(token), sentTo, expiresAt: new Date(Date.now() + ttl) } });
    return token;
  }

  private async useToken(token: string, purpose: "email_verify" | "password_reset") {
    const t = await systemDb.verificationToken.findUnique({ where: { tokenHash: hashSecret(token) } });
    const invalid = new DomainError("invalid_link", "This link has expired or was already used. Ask for a new one.", 400);
    if (!t || t.purpose !== purpose || t.usedAt || t.expiresAt <= new Date() || t.attempts >= MAX_TOKEN_ATTEMPTS) {
      if (t && !t.usedAt) await systemDb.verificationToken.update({ where: { id: t.id }, data: { attempts: { increment: 1 } } });
      throw invalid;
    }
    const used = await systemDb.verificationToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count !== 1) throw invalid; // lost a race with another use of the same link
    return t;
  }

  private email(to: string, subject: string, text: string) {
    return this.queues.add("notify", "notify.email", { to, subject, text });
  }

  private async workspaces(userId: string) {
    const m = await systemDb.workspaceMember.findMany({ where: { userId }, include: { workspace: true }, orderBy: { joinedAt: "asc" } });
    return m.map((x) => ({ id: x.workspaceId, name: x.workspace.name, role: x.role }));
  }
}
