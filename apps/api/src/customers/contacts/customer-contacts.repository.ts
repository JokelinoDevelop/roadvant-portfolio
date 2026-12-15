import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { customerContacts } from "@/core/database/schemas";

import type {
  CreateCustomerContactInput,
  UpdateCustomerContactInput,
} from "./dto/customer-contact.dto";

type ContactScope = { organizationId: string; customerId: string };

@Injectable()
export class CustomerContactsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Current contacts by name, then archived ones when included. */
  list({ organizationId, customerId }: ContactScope, includeArchived: boolean) {
    return this.txHost.tx
      .select()
      .from(customerContacts)
      .where(
        and(
          eq(customerContacts.organizationId, organizationId),
          eq(customerContacts.customerId, customerId),
          includeArchived ? undefined : isNull(customerContacts.archivedAt)
        )
      )
      .orderBy(
        sql`${customerContacts.archivedAt} IS NOT NULL`,
        asc(customerContacts.name),
        asc(customerContacts.id)
      );
  }

  async create(scope: ContactScope, input: CreateCustomerContactInput) {
    const [contact] = await this.txHost.tx
      .insert(customerContacts)
      .values({ ...input, ...scope })
      .returning();

    if (!contact) {
      throw new Error("Customer contact insert returned no row");
    }

    return contact;
  }

  async update(
    scope: ContactScope,
    contactId: string,
    changes: UpdateCustomerContactInput | { archivedAt: Date | null }
  ) {
    const [contact] = await this.txHost.tx
      .update(customerContacts)
      .set(changes)
      .where(
        and(
          eq(customerContacts.organizationId, scope.organizationId),
          eq(customerContacts.customerId, scope.customerId),
          eq(customerContacts.id, contactId)
        )
      )
      .returning();

    return contact ?? null;
  }
}
