import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { Ctx } from "../../common/ctx.decorator";
import type { AppRequest, RequestContext } from "../../common/request-context";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { WorkspacesService } from "./workspaces.service";

const InviteSchema = z.object({ email: z.string().email() });

@Controller("workspaces")
@UseGuards(SessionGuard)
export class WorkspacesController {
  constructor(private readonly svc: WorkspacesService) {}

  @Get()
  list(@Req() req: AppRequest) {
    return this.svc.listMine(req.ctx!.userId);
  }

  /** Members of the active workspace with their names, so owners can grant project access. */
  @Get("members")
  members(@Ctx() ctx: RequestContext) {
    return this.svc.listMembers(ctx);
  }

  @Post("members")
  invite(@Ctx() ctx: RequestContext, @Body(new ZodPipe(InviteSchema)) body: { email: string }) {
    return this.svc.addMember(ctx, body.email);
  }
}
