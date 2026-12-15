import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";
import type { MockProxy } from "vitest-mock-extended";

import type { Customer } from "@/core/database/schemas";

import { CustomerContactEmailAlreadyExistsException } from "../customer.exceptions";
import { CustomersService } from "../customers.service";
import { CustomerContactsRepository } from "./customer-contacts.repository";
import { CustomerContactsService } from "./customer-contacts.service";

const scope = {
  organizationId: "11111111-1111-4111-8111-111111111111",
  customerId: "22222222-2222-4222-8222-222222222222",
};

/** What node-postgres throws for a rejected unique index. */
function uniqueViolation(constraint: string) {
  return Object.assign(new Error("duplicate key value"), {
    code: "23505",
    constraint,
  });
}

describe(CustomerContactsService, () => {
  let repository: MockProxy<CustomerContactsRepository>;
  let service: CustomerContactsService;

  beforeEach(() => {
    const customers = mock<CustomersService>();
    customers.get.mockResolvedValue(mock<Customer>());
    repository = mock<CustomerContactsRepository>();
    service = new CustomerContactsService(customers, repository);
  });

  it("reports an email the customer already has as a conflict", async () => {
    repository.create.mockRejectedValue(
      uniqueViolation("customer_contacts_customer_email_uidx")
    );

    await expect(
      service.create(scope, {
        name: "Dana",
        email: "dana@acme.test",
        role: "receiving",
      })
    ).rejects.toBeInstanceOf(CustomerContactEmailAlreadyExistsException);
  });

  it("reports changing to a taken email as a conflict", async () => {
    repository.update.mockRejectedValue(
      uniqueViolation("customer_contacts_customer_email_uidx")
    );

    await expect(
      service.update(scope, "33333333-3333-4333-8333-333333333333", {
        email: "taken@acme.test",
      })
    ).rejects.toBeInstanceOf(CustomerContactEmailAlreadyExistsException);
  });

  it("does not disguise other database failures as an email conflict", async () => {
    repository.create.mockRejectedValue(uniqueViolation("some_other_uidx"));

    await expect(
      service.create(scope, {
        name: "Dana",
        email: "dana@acme.test",
        role: "billing",
      })
    ).rejects.toMatchObject({ constraint: "some_other_uidx" });
  });
});
