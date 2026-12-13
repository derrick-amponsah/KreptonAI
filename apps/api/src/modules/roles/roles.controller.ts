import { Body, Controller, Delete, Get, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { PROJECT_ROLES } from "@krepton/shared";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { RolesService } from "./roles.service";

const AssignSchema = z.object({ userId: z.string().uuid(), role: z.enum(PROJECT_ROLES), financeAccess: z.boolean().optional() });

@Controller("projects/:projectId/roles")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class RolesController {
  constructor(private readonly svc: RolesService) {}

  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.list(ctx, projectId);
  }

  @Post()
  @Requires("roles.manage")
  assign(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(AssignSchema)) body: z.infer<typeof AssignSchema>) {
    return this.svc.assign(ctx, projectId, body);
  }

  @Delete(":grantId")
  @Requires("roles.manage")
  revoke(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("grantId") grantId: string) {
    return this.svc.revoke(ctx, projectId, grantId);
  }
}
