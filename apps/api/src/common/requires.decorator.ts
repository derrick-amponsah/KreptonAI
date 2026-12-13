import { SetMetadata } from "@nestjs/common";
import type { Action } from "@krepton/shared";

export const REQUIRES_KEY = "krepton:requires";
/** Declares the permission a route needs on the project in its :projectId param. */
export const Requires = (action: Action) => SetMetadata(REQUIRES_KEY, action);
