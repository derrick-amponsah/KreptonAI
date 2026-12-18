import { Body, Controller, Get, Param, Post, Put, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { BUTTONS, FONTS, HEADERS, RADII, SPACINGS, SURFACES, WIDTHS } from "@krepton/shared";
import { ProjectsService } from "./projects.service";

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
/** Only fixed choices and a hex colour: a theme can never carry arbitrary CSS. */
const ThemeSchema = z.object({
  preset: z.string().max(30),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid colour"),
  surface: z.enum(keys(SURFACES)),
  font: z.enum(keys(FONTS)),
  headingFont: z.enum(keys(FONTS)),
  radius: z.enum(keys(RADII)),
  button: z.enum(keys(BUTTONS)),
  spacing: z.enum(keys(SPACINGS)),
  width: z.enum(keys(WIDTHS)),
  header: z.enum(keys(HEADERS)),
});

const CreateSchema = z.object({ name: z.string().min(1, "Enter a project name"), type: z.enum(["landing", "website", "store"]) });

@Controller("projects")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ProjectsController {
  constructor(private readonly svc: ProjectsService) {}

  @Post()
  create(@Ctx() ctx: RequestContext, @Body(new ZodPipe(CreateSchema)) body: z.infer<typeof CreateSchema>) {
    return this.svc.create(ctx, body);
  }

  @Get()
  list(@Ctx() ctx: RequestContext) {
    return this.svc.list(ctx);
  }

  @Get(":projectId/theme")
  @Requires("project.view")
  theme(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.getTheme(ctx, projectId);
  }

  @Put(":projectId/theme")
  @Requires("project.edit")
  setTheme(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(ThemeSchema)) body: z.infer<typeof ThemeSchema>) {
    return this.svc.setTheme(ctx, projectId, body);
  }

  @Get(":projectId")
  @Requires("project.view")
  get(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.get(ctx, projectId);
  }

  @Post(":projectId/offline")
  @Requires("site.take_offline")
  offline(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { confirmSubdomain: string }) {
    return this.svc.takeOffline(ctx, projectId, body.confirmSubdomain);
  }
}
