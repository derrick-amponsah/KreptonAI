import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ZodPipe } from "../../common/zod.pipe";
import { revokeSession, SESSION_COOKIE, sessionCookie } from "../../common/sessions";
import { AuthService } from "./auth.service";
import {
  ChangePasswordSchema, ProfileSchema, ResetConfirmSchema, ResetRequestSchema, SignInSchema, SignUpSchema, VerifyEmailSchema,
  type ProfileInput, type SignInInput, type SignUpInput,
} from "./auth.schemas";

const client = (req: Request) => ({ userAgent: req.headers["user-agent"], ip: req.ip });

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("sign-up")
  async signUp(@Body(new ZodPipe(SignUpSchema)) body: SignUpInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.signUp(body, client(req));
    res.cookie(SESSION_COOKIE, r.session.token, sessionCookie(r.session));
    return { userId: r.userId, workspaceId: r.workspaceId };
  }

  @Post("sign-in")
  @HttpCode(200)
  async signIn(@Body(new ZodPipe(SignInSchema)) body: SignInInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.signIn(body, client(req));
    res.cookie(SESSION_COOKIE, r.session.token, sessionCookie(r.session));
    return { userId: r.userId, workspaces: r.workspaces };
  }

  /** The signed-in user and their workspaces; 401 when signed out. Used by the web app shell. */
  @Get("me")
  me(@Req() req: Request) {
    return this.auth.me(req.cookies?.[SESSION_COOKIE]);
  }

  @Patch("me")
  updateProfile(@Req() req: Request, @Body(new ZodPipe(ProfileSchema)) body: ProfileInput) {
    return this.auth.updateProfile(req.cookies?.[SESSION_COOKIE], body);
  }

  @Post("password")
  @HttpCode(200)
  changePassword(@Req() req: Request, @Body(new ZodPipe(ChangePasswordSchema)) body: { currentPassword: string; newPassword: string }) {
    return this.auth.changePassword(req.cookies?.[SESSION_COOKIE], body.currentPassword, body.newPassword);
  }

  /** Browsers where this account is signed in (table sessions). */
  @Get("sessions")
  sessions(@Req() req: Request) {
    return this.auth.listSessions(req.cookies?.[SESSION_COOKIE]);
  }

  @Post("sessions/revoke-others")
  @HttpCode(200)
  revokeOthers(@Req() req: Request) {
    return this.auth.revokeOtherSessions(req.cookies?.[SESSION_COOKIE]);
  }

  @Post("sign-out")
  @HttpCode(200)
  async signOut(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await revokeSession(req.cookies?.[SESSION_COOKIE]);
    res.clearCookie(SESSION_COOKIE, sessionCookie());
    return { ok: true };
  }

  @Post("password-reset")
  @HttpCode(200)
  requestReset(@Body(new ZodPipe(ResetRequestSchema)) body: { email: string }) {
    return this.auth.requestPasswordReset(body.email);
  }

  @Post("password-reset/confirm")
  @HttpCode(200)
  confirmReset(@Body(new ZodPipe(ResetConfirmSchema)) body: { token: string; password: string }) {
    return this.auth.resetPassword(body.token, body.password);
  }

  @Post("verify-email")
  @HttpCode(200)
  verifyEmail(@Body(new ZodPipe(VerifyEmailSchema)) body: { token: string }) {
    return this.auth.verifyEmail(body.token);
  }

  @Post("verify-email/resend")
  @HttpCode(200)
  resend(@Req() req: Request) {
    return this.auth.resendVerification(req.cookies?.[SESSION_COOKIE]);
  }
}
