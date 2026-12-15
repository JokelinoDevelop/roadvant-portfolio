import { Global, Module } from "@nestjs/common";

import { CustomerScopeGuard } from "./customer-scope.guard";
import { CustomerScopeRepository } from "./customer-scope.repository";
import { CustomerScopeService } from "./customer-scope.service";

/**
 * Global, like `OrganizationLockModule`, so the guard the scope decorators
 * attach to customers, deliveries, analytics, roster drivers, organizations
 * and notifications resolves in every module without each importing it.
 */
@Global()
@Module({
  providers: [
    CustomerScopeRepository,
    CustomerScopeService,
    CustomerScopeGuard,
  ],
  exports: [CustomerScopeService, CustomerScopeGuard],
})
export class CustomerScopeModule {}
