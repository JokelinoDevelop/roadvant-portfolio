import { Injectable } from "@nestjs/common";

import type { Customer } from "@/core/database/schemas";

import { CustomerArchivedException } from "../customer.exceptions";

@Injectable()
export class CustomerPolicy {
  /**
   * Archived customers retain existing deliveries but cannot receive new assignments.
   * The caller must resolve the customer and coordinate concurrent archive writes.
   * @throws {CustomerArchivedException} when the customer is archived.
   */
  assertAssignableToDelivery(customer: Pick<Customer, "archivedAt">): void {
    if (customer.archivedAt) {
      throw new CustomerArchivedException();
    }
  }
}
