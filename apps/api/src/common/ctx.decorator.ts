import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { AppRequest, RequestContext } from "./request-context";

/** Injects the signed-in user's tenant context into a controller method. */
export const Ctx = createParamDecorator((_: unknown, ec: ExecutionContext): RequestContext => {
  const req = ec.switchToHttp().getRequest<AppRequest>();
  if (!req.ctx) throw new Error("SessionGuard must run before @Ctx()");
  return req.ctx;
});
