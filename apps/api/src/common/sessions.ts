import { createHmac, randomBytes } from "node:crypto";
import type { CookieOptions } from "express";
import { systemDb } from "@krepton/db";
import { env } from "../config/env";

// Database-backed sessions (table "sessions"). The cookie holds a random token; only an HMAC of it
// is stored, so a database leak cannot be replayed as a cookie. Sign-out and password resets revoke rows.

export const SESSION_COOKIE = "krepton_session";
const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000; // "Keep me signed in"
const BROWSER_MS = 12 * 60 * 60 * 1000; // otherwise: until the browser closes, at most 12 hours
const TOUCH_MS = 5 * 60 * 1000;

export function hashSecret(value: string): string {
  return createHmac("sha256", env.SESSION_SECRET).update(value).digest("hex");
}

export function newSecret(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export async function createSession(userId: string, o: { rememberMe: boolean; userAgent?: string; ip?: string }) {
  const token = newSecret();
  const expiresAt = new Date(Date.now() + (o.rememberMe ? REMEMBER_MS : BROWSER_MS));
  await systemDb.session.create({
    data: {
      userId, tokenHash: hashSecret(token), rememberMe: o.rememberMe, expiresAt,
      userAgent: o.userAgent?.slice(0, 300), ipHash: o.ip ? hashSecret(`ip:${o.ip}`) : undefined,
    },
  });
  return { token, expiresAt, rememberMe: o.rememberMe };
}

/** Returns the signed-in user for a cookie token, or null when missing, expired, revoked or suspended. */
export async function resolveSession(token: string | undefined): Promise<{ sessionId: string; userId: string } | null> {
  if (!token) return null;
  const s = await systemDb.session.findUnique({ where: { tokenHash: hashSecret(token) }, include: { user: { select: { status: true } } } });
  if (!s || s.revokedAt || s.expiresAt <= new Date() || s.user.status !== "active") return null;
  if (Date.now() - s.lastSeenAt.getTime() > TOUCH_MS) {
    await systemDb.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
  }
  return { sessionId: s.id, userId: s.userId };
}

export async function revokeSession(token: string | undefined) {
  if (!token) return;
  await systemDb.session.updateMany({ where: { tokenHash: hashSecret(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeAllSessions(userId: string) {
  await systemDb.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Persistent cookie only when the user asked to stay signed in; otherwise a browser-session cookie. */
export function sessionCookie(s?: { expiresAt: Date; rememberMe: boolean }): CookieOptions {
  return {
    httpOnly: true, sameSite: "lax", secure: env.NODE_ENV === "production", path: "/",
    ...(s?.rememberMe ? { expires: s.expiresAt } : {}),
  };
}
