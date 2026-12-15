import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, exists, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  carriers,
  customers,
  deliveries,
  driverRequests,
  invitations,
  members,
  organizations,
  rosterDrivers,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

@Injectable()
export class OrganizationSetupRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Which setup steps the organization has completed, in one statement. A
   * step counts once its record exists, archived or not. Customers, loads and
   * driver requests count only within the viewer's customer scope, so a
   * restricted member is never pointed at a load they cannot open. Carriers,
   * drivers and teammates stay organization-wide. `undefined` when the
   * organization does not exist.
   */
  async findProgress(organizationId: string, scope: CustomerScope) {
    const { tx } = this.txHost;

    const customer = tx
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          customerInScope(scope, customers.id)
        )
      );

    const carrier = tx
      .select({ id: carriers.id })
      .from(carriers)
      .where(eq(carriers.organizationId, organizationId));

    const rosterDriver = tx
      .select({ id: rosterDrivers.id })
      .from(rosterDrivers)
      .where(eq(rosterDrivers.organizationId, organizationId));

    const visibleDeliveries = and(
      eq(deliveries.organizationId, organizationId),
      customerInScope(scope, deliveries.customerId)
    );

    const delivery = tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(visibleDeliveries);

    const driverRequest = tx
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(visibleDeliveries);

    // The creator is always a member, so a teammate is a second row.
    const secondMember = tx
      .select({ id: members.id })
      .from(members)
      .where(eq(members.organizationId, organizationId))
      .offset(1);

    // Any invitation counts, whatever became of it: the step is about
    // learning to invite, and must not reopen when one is declined.
    const invitation = tx
      .select({ id: invitations.id })
      .from(invitations)
      .where(eq(invitations.organizationId, organizationId));

    const latestDelivery = tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(visibleDeliveries)
      .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
      .limit(1);

    const [progress] = await tx
      .select({
        dismissedAt: organizations.setupGuideDismissedAt,
        // A broker hires carriers; a fleet runs its own drivers. Either counts.
        hasCarrierOrDriver: asBoolean(
          or(exists(carrier), exists(rosterDriver))
        ),
        hasCustomer: asBoolean(exists(customer)),
        hasDelivery: asBoolean(exists(delivery)),
        hasDriverRequest: asBoolean(exists(driverRequest)),
        hasTeammate: asBoolean(or(exists(secondMember), exists(invitation))),
        latestDeliveryId: sql<string | null>`(${latestDelivery})`,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    return progress;
  }

  /** Records the first dismissal; a later one keeps the original instant. */
  async dismissGuide(organizationId: string, dismissedAt: Date) {
    await this.txHost.tx
      .update(organizations)
      .set({
        // Encoded as the column's own type: a bare `Date` parameter would be
        // written in the server's local time.
        setupGuideDismissedAt: sql`coalesce(${organizations.setupGuideDismissedAt}, ${sql.param(dismissedAt, organizations.setupGuideDismissedAt)})`,
      })
      .where(eq(organizations.id, organizationId));
  }
}

function asBoolean(condition: SQL | undefined) {
  return sql<boolean>`${condition}`;
}
