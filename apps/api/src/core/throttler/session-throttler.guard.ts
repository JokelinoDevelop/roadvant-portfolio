import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Request } from "express";

import { env } from "@/env";

import { getThrottlerTracker } from "./throttler-tracker";

/** The global rate limit, counted per session for signed-in callers. */
@Injectable()
export class SessionThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(request: Request): Promise<string> {
    return getThrottlerTracker(request, env.BETTER_AUTH_SECRET);
  }
}
