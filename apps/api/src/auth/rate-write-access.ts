import { ForbiddenException } from "@nestjs/common";
import type { AuthService } from "@thallesp/nestjs-better-auth";

import type { Auth } from "./auth.config";

/**
 * Refuses a write that carries pay without `rate:update`: a load's rates or a
 * carrier's detention terms. They ride on bodies whose endpoints other roles
 * may call, so the endpoint permission alone cannot guard them; the web leaves
 * the fields out for roles that may not change them.
 */
export async function assertMayWriteRates(
  authService: AuthService<Auth>,
  organizationId: string,
  headers: Headers,
  sendsRates: boolean
): Promise<void> {
  if (!sendsRates) {
    return;
  }

  const permissionCheck = await authService.api.hasPermission({
    body: { organizationId, permissions: { rate: ["update"] } },
    headers,
  });

  if (permissionCheck?.success !== true) {
    throw new ForbiddenException("Your role cannot change rates");
  }
}

/** Whether any of these pay fields is being set or cleared. */
export function sendsAny<Body extends object>(
  body: Body,
  fields: readonly (keyof Body)[]
): boolean {
  return fields.some((field) => body[field] !== undefined);
}
