import { Injectable } from "@nestjs/common";

import { ALL_CUSTOMERS_SCOPE } from "./customer-scope";
import type { CustomerScope } from "./customer-scope";
import { CustomerScopeRepository } from "./customer-scope.repository";

/**
 * Resolves and checks the customer scope. Resolved per request and never
 * cached, so a change to someone's access or teams applies on their next one.
 */
@Injectable()
export class CustomerScopeService {
  constructor(private readonly repository: CustomerScopeRepository) {}

  /**
   * The viewer's scope in the organization. Someone who is not a member gets a
   * `teams` scope, which matches nothing, so a missing membership fails closed.
   */
  async resolve(
    organizationId: string,
    userId: string
  ): Promise<CustomerScope> {
    const seesAll = await this.repository.findSeesAllCustomers(
      organizationId,
      userId
    );

    return seesAll === true
      ? ALL_CUSTOMERS_SCOPE
      : { kind: "teams", organizationId, userId };
  }

  isCustomerVisible(
    scope: CustomerScope,
    organizationId: string,
    customerId: string
  ) {
    return this.repository.isCustomerVisible(scope, organizationId, customerId);
  }

  isDeliveryVisible(
    scope: CustomerScope,
    organizationId: string,
    deliveryId: string
  ) {
    return this.repository.isDeliveryVisible(scope, organizationId, deliveryId);
  }
}
