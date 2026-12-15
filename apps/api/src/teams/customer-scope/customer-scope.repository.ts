import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { customers, deliveries, members } from "@/core/database/schemas";

import type { CustomerScope } from "./customer-scope";
import { customerInScope, memberSeesAllCustomers } from "./customer-scope.sql";

@Injectable()
export class CustomerScopeRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Undefined when the user is not a member of the organization. */
  async findSeesAllCustomers(organizationId: string, userId: string) {
    const [membership] = await this.txHost.tx
      .select({ seesAll: memberSeesAllCustomers(members).mapWith(Boolean) })
      .from(members)
      .where(
        and(
          eq(members.organizationId, organizationId),
          eq(members.userId, userId)
        )
      )
      .limit(1);

    return membership?.seesAll;
  }

  async isCustomerVisible(
    scope: CustomerScope,
    organizationId: string,
    customerId: string
  ) {
    const [customer] = await this.txHost.tx
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          eq(customers.id, customerId),
          customerInScope(scope, customers.id)
        )
      )
      .limit(1);

    return customer !== undefined;
  }

  async isDeliveryVisible(
    scope: CustomerScope,
    organizationId: string,
    deliveryId: string
  ) {
    const [delivery] = await this.txHost.tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId),
          customerInScope(scope, deliveries.customerId)
        )
      )
      .limit(1);

    return delivery !== undefined;
  }
}
