import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { NotificationKind } from "@roadvant/shared/notifications";
import {
  ORGANIZATION_ROLES,
  organizationRoles,
} from "@roadvant/shared/organization-permissions";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  members,
  notificationPreferences,
  users,
} from "@/core/database/schemas";
import { memberCanSeeCustomer } from "@/teams/customer-scope/customer-scope.sql";

/** Roles whose members may read deliveries, from the shared permission table. */
const DELIVERY_READER_ROLES = ORGANIZATION_ROLES.filter((role) =>
  organizationRoles[role].statements.delivery.includes("read")
);

/** Who receives organization notifications; reads the members table only. */
@Injectable()
export class NotificationRecipientsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Members of the organization who can read deliveries and whose customer
   * scope covers the delivery's customer, except `excludedUserId`, each with
   * their stored choice for `kind` (null when they kept the default).
   */
  findDeliveryReaders(
    organizationId: string,
    deliveryId: string,
    excludedUserId: string | null,
    kind: NotificationKind
  ) {
    const deliveryCustomer = sql`(SELECT ${deliveries.customerId} FROM ${deliveries} WHERE ${deliveries.id} = ${deliveryId})`;

    return this.txHost.tx
      .select({
        userId: members.userId,
        choice: {
          inApp: notificationPreferences.inApp,
          email: notificationPreferences.email,
        },
      })
      .from(members)
      .leftJoin(
        notificationPreferences,
        and(
          eq(notificationPreferences.userId, members.userId),
          eq(notificationPreferences.organizationId, members.organizationId),
          eq(notificationPreferences.kind, kind)
        )
      )
      .where(
        and(
          eq(members.organizationId, organizationId),
          inArray(members.role, DELIVERY_READER_ROLES),
          memberCanSeeCustomer(members, deliveryCustomer),
          excludedUserId ? ne(members.userId, excludedUserId) : undefined
        )
      );
  }

  /**
   * The driver a request reaches: the user it was matched to, or else the
   * user whose verified email it was sent to (the rule that lets a driver see
   * a request sent to that address). Never an account being deleted.
   */
  async findRequestDriverId(request: {
    email: string;
    matchedUserId: string | null;
  }) {
    const addressee = request.matchedUserId
      ? eq(users.id, request.matchedUserId)
      : and(
          eq(sql`lower(${users.email})`, request.email.toLowerCase()),
          eq(users.emailVerified, true)
        );

    const [row] = await this.txHost.tx
      .select({ id: users.id })
      .from(users)
      .where(and(addressee, isNull(users.deletionRequestedAt)))
      .limit(1);

    return row?.id;
  }
}
