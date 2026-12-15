import type { INestApplication } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import { vi } from "vitest";

import type { Auth } from "@/auth/auth.config";

type ActiveMemberRole = Awaited<
  ReturnType<AuthService<Auth>["api"]["getActiveMemberRole"]>
>;

/**
 * Replaces the role lookup that decides a response's allowed actions and
 * carrier pay, while endpoint access keeps using the real permission check.
 */
export function stubMemberRole(
  app: INestApplication,
  organizationId: string,
  outcome: { role: string } | Error
) {
  const authService = app.get<AuthService<Auth>>(AuthService);

  const originalLookup = authService.api.getActiveMemberRole.bind(
    authService.api
  );

  return vi
    .spyOn(authService.api, "getActiveMemberRole")
    .mockImplementation((input) => {
      if (input?.query?.organizationId !== organizationId) {
        return originalLookup(input);
      }

      return outcome instanceof Error
        ? Promise.reject(outcome)
        : // SAFETY: The test supplies only the role the code reads.
          Promise.resolve(outcome as ActiveMemberRole);
    });
}
