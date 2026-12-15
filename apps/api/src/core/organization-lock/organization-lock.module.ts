import { Global, Module } from "@nestjs/common";

import { OrganizationLockGuard } from "./organization-lock.guard";
import { OrganizationLockRepository } from "./organization-lock.repository";
import { OrganizationLockService } from "./organization-lock.service";

/**
 * Global so the guard that `RequireOrganizationPermissions` attaches to any
 * controller, and the delivery transaction boundary, can resolve it.
 */
@Global()
@Module({
  providers: [
    OrganizationLockRepository,
    OrganizationLockService,
    OrganizationLockGuard,
  ],
  exports: [OrganizationLockService, OrganizationLockGuard],
})
export class CoreOrganizationLockModule {}
