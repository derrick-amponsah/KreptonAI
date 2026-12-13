import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { CollectionSchema, type CollectionInput } from "./collections.schema";
import { CollectionsService } from "./collections.service";

@Controller("projects/:projectId/collections")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class CollectionsController {
  constructor(private readonly svc: CollectionsService) {}

  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.list(ctx, projectId);
  }

  @Post()
  @Requires("catalog.manage")
  create(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(CollectionSchema)) body: CollectionInput) {
    return this.svc.create(ctx, projectId, body.name);
  }

  @Patch(":collectionId")
  @Requires("catalog.manage")
  rename(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("collectionId") collectionId: string, @Body(new ZodPipe(CollectionSchema)) body: CollectionInput) {
    return this.svc.rename(ctx, projectId, collectionId, body.name);
  }

  @Delete(":collectionId")
  @Requires("catalog.manage")
  remove(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("collectionId") collectionId: string) {
    return this.svc.remove(ctx, projectId, collectionId);
  }
}
