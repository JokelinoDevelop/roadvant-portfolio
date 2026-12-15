import { Injectable } from "@nestjs/common";

import { isUniqueViolation } from "@/common/database/errors";

import {
  CustomerContactEmailAlreadyExistsException,
  CustomerContactNotFoundException,
} from "../customer.exceptions";
import { CustomersService } from "../customers.service";
import { CustomerContactsRepository } from "./customer-contacts.repository";
import type {
  CreateCustomerContactInput,
  UpdateCustomerContactInput,
} from "./dto/customer-contact.dto";

type ContactScope = { organizationId: string; customerId: string };

/**
 * The people at a customer. Every operation first resolves the customer within
 * the active organization, so another tenant's customer looks missing. An
 * email is unique per customer, archived entries included: unarchive instead
 * of re-adding.
 */
@Injectable()
export class CustomerContactsService {
  constructor(
    private readonly customers: CustomersService,
    private readonly contacts: CustomerContactsRepository
  ) {}

  async list(scope: ContactScope, includeArchived: boolean) {
    await this.customers.get(scope.organizationId, scope.customerId);

    return { data: await this.contacts.list(scope, includeArchived) };
  }

  async create(scope: ContactScope, input: CreateCustomerContactInput) {
    await this.customers.get(scope.organizationId, scope.customerId);

    return withEmailConflict(() => this.contacts.create(scope, input));
  }

  update(
    scope: ContactScope,
    contactId: string,
    input: UpdateCustomerContactInput
  ) {
    return this.write(scope, contactId, input);
  }

  archive(scope: ContactScope, contactId: string) {
    return this.write(scope, contactId, { archivedAt: new Date() });
  }

  unarchive(scope: ContactScope, contactId: string) {
    return this.write(scope, contactId, { archivedAt: null });
  }

  private async write(
    scope: ContactScope,
    contactId: string,
    changes: UpdateCustomerContactInput | { archivedAt: Date | null }
  ) {
    await this.customers.get(scope.organizationId, scope.customerId);

    const contact = await withEmailConflict(() =>
      this.contacts.update(scope, contactId, changes)
    );

    if (!contact) {
      throw new CustomerContactNotFoundException();
    }

    return contact;
  }
}

async function withEmailConflict<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, "customer_contacts_customer_email_uidx")) {
      throw new CustomerContactEmailAlreadyExistsException();
    }

    throw error;
  }
}
