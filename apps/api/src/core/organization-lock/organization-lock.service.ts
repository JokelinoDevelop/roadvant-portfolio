import { Injectable } from "@nestjs/common";

import { OrganizationDeletionScheduledException } from "./organization-lock.exceptions";
import { OrganizationLockRepository } from "./organization-lock.repository";

/**
 * The organization write lock while deletion is scheduled. Two places call
 * it, which between them every organization write passes through:
 * `OrganizationLockGuard` (every organization-scoped API write) and
 * `DeliveryTransactionsService.withLockedDelivery` (every delivery lifecycle
 * write, drivers' and tracking included).
 */
@Injectable()
export class OrganizationLockService {
  constructor(private readonly locks: OrganizationLockRepository) {}

  async assertWritable(organizationId: string) {
    if (await this.locks.findDeletionRequestedAt(organizationId)) {
      throw new OrganizationDeletionScheduledException();
    }
  }
}
