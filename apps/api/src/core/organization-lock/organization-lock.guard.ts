import { Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { z } from "zod";

import { ALLOWED_WHILE_DELETION_SCHEDULED } from "./organization-lock.decorator";
import { OrganizationLockService } from "./organization-lock.service";

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** The part of the request the session guard filled in. */
const requestSchema = z.object({
  method: z.string(),
  session: z
    .object({
      session: z.object({ activeOrganizationId: z.string().nullish() }),
    })
    .nullish(),
});

/**
 * Rejects writes to an organization scheduled for deletion. Applied by
 * `RequireOrganizationPermissions`, so every organization-scoped endpoint has
 * it; reads always pass, and so do handlers marked
 * `AllowedWhileDeletionScheduled`.
 */
@Injectable()
export class OrganizationLockGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly lock: OrganizationLockService
  ) {}

  async canActivate(context: ExecutionContext) {
    const { method, session } = requestSchema.parse(
      context.switchToHttp().getRequest()
    );

    const allowed = this.reflector.getAllAndOverride<boolean | undefined>(
      ALLOWED_WHILE_DELETION_SCHEDULED,
      [context.getHandler(), context.getClass()]
    );

    const organizationId = session?.session.activeOrganizationId;

    if (READ_METHODS.has(method) || allowed || !organizationId) {
      return true;
    }

    await this.lock.assertWritable(organizationId);

    return true;
  }
}
