import { Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { AnalyticsService } from "./analytics.service";

/** Reads a small body ourselves when the beacon sent text/plain (no CORS preflight from published sites). */
function readBody(req: Request): Promise<unknown> {
  if (req.body && typeof req.body === "object" && Object.keys(req.body).length) return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let data = "";
    let done = false;
    const finish = (v: unknown) => { if (!done) { done = true; resolve(v); } };
    req.on("data", (c: Buffer) => { data += c; if (data.length > 2048) { finish(null); req.destroy(); } });
    req.on("end", () => { try { finish(JSON.parse(data)); } catch { finish(null); } });
    req.on("error", () => finish(null));
  });
}

@Controller("public/events")
export class PublicEventsController {
  constructor(private readonly svc: AnalyticsService) {}

  @Post()
  @HttpCode(204)
  async record(@Req() req: Request) {
    await this.svc.record(await readBody(req));
  }
}

@Controller("projects/:projectId/analytics")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class AnalyticsController {
  constructor(private readonly svc: AnalyticsService) {}

  @Get()
  @Requires("order.read")
  summary(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Query("range") range?: string) {
    return this.svc.summary(ctx, projectId, Number(range) || 30);
  }
}
