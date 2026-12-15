import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, isNull } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  customerContacts,
  deliveries,
  deliveryCustomerNotices,
  organizations,
} from "@/core/database/schemas";
import type { CustomerContact } from "@/core/database/schemas";

import { CustomerNoticeInsertReturnedNoRowError } from "./customer-notices.exceptions";

type CustomerNoticeInsert = typeof deliveryCustomerNotices.$inferInsert;

@Injectable()
export class CustomerNoticesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** What the mail names the sender and the shipment by. */
  async findSender(organizationId: string, deliveryId: string) {
    const [row] = await this.txHost.tx
      .select({
        organizationName: organizations.name,
        customerReference: deliveries.customerReference,
      })
      .from(deliveries)
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId)
        )
      )
      .limit(1);

    return row;
  }

  async findLatestSentAt(deliveryId: string) {
    const [row] = await this.txHost.tx
      .select({ sentAt: deliveryCustomerNotices.sentAt })
      .from(deliveryCustomerNotices)
      .where(eq(deliveryCustomerNotices.deliveryId, deliveryId))
      .orderBy(desc(deliveryCustomerNotices.sentAt))
      .limit(1);

    return row?.sentAt;
  }

  /** Whether the customer was already told about this stop, by anyone. */
  async hasNoticeForStop(deliveryId: string, stopId: string) {
    const [row] = await this.txHost.tx
      .select({ id: deliveryCustomerNotices.id })
      .from(deliveryCustomerNotices)
      .where(
        and(
          eq(deliveryCustomerNotices.deliveryId, deliveryId),
          eq(deliveryCustomerNotices.stopId, stopId)
        )
      )
      .limit(1);

    return row !== undefined;
  }

  /** The customer's current contacts in one role, oldest first. */
  async findContactEmails(
    organizationId: string,
    customerId: string,
    role: CustomerContact["role"],
    limit: number
  ) {
    const rows = await this.txHost.tx
      .select({ email: customerContacts.email })
      .from(customerContacts)
      .where(
        and(
          eq(customerContacts.organizationId, organizationId),
          eq(customerContacts.customerId, customerId),
          eq(customerContacts.role, role),
          isNull(customerContacts.archivedAt)
        )
      )
      .orderBy(asc(customerContacts.createdAt), asc(customerContacts.id))
      .limit(limit);

    return rows.map((row) => row.email);
  }

  async insert(notice: CustomerNoticeInsert) {
    const [created] = await this.txHost.tx
      .insert(deliveryCustomerNotices)
      .values(notice)
      .returning({
        id: deliveryCustomerNotices.id,
        sentAt: deliveryCustomerNotices.sentAt,
      });

    if (!created) {
      throw new CustomerNoticeInsertReturnedNoRowError();
    }

    return created;
  }
}
