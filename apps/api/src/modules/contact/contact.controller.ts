import { Body, Controller, Param, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ContactService } from "./contact.service";

@Controller("projects/:projectId/contact/whatsapp")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ContactController {
  constructor(private readonly svc: ContactService) {}

  @Post()
  @Requires("project.edit")
  start(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { phone: string; openingMessage?: string }) {
    return this.svc.start(ctx, projectId, body.phone, body.openingMessage);
  }

  @Post(":linkId/verify")
  @Requires("project.edit")
  verify(@Ctx() ctx: RequestContext, @Param("linkId") linkId: string, @Body() body: { code: string }) {
    return this.svc.verify(ctx, linkId, body.code);
  }
}
