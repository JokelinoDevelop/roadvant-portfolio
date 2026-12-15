import { BadRequestException } from "@nestjs/common";

import type { AppSession } from "@/auth/auth.config";

export function requireActiveOrganizationId(session: AppSession): string {
  const { activeOrganizationId } = session.session;

  if (!activeOrganizationId) {
    throw new BadRequestException("An active organization must be set");
  }

  return activeOrganizationId;
}
