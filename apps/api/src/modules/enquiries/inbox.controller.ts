import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { EnquiriesService } from "./enquiries.service";
import { ReplySchema, type ReplyInput } from "./enquiry.schema";

@Controller("projects/:projectId/enquiries")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class InboxController {
  constructor(private readonly svc: EnquiriesService) {}

  @Get()
  @Requires("enquiry.read")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.inbox(ctx, projectId);
  }

  @Get(":enquiryId")
  @Requires("enquiry.read")
  thread(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("enquiryId") enquiryId: string) {
    return this.svc.thread(ctx, projectId, enquiryId);
  }

  @Post(":enquiryId/messages")
  @Requires("enquiry.read")
  reply(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("enquiryId") enquiryId: string, @Body(new ZodPipe(ReplySchema)) body: ReplyInput) {
    return this.svc.reply(ctx, projectId, enquiryId, body);
  }

  @Post(":enquiryId/read")
  @Requires("enquiry.read")
  read(@Ctx() ctx: RequestContext, @Param("enquiryId") enquiryId: string) {
    return this.svc.markRead(ctx, enquiryId);
  }
}
