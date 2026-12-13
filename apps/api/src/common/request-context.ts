import type { Request } from "express";
import type { Grant } from "@krepton/shared";

export interface RequestContext {
  userId: string;
  workspaceId: string;
  grants?: Grant[]; // filled by ProjectAccessGuard for the project in the URL
}

export type AppRequest = Request & { ctx?: RequestContext };
