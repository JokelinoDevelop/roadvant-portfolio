import { customerContacts } from "@/core/database/schemas";
import { CustomerContactsRepository } from "@/customers/contacts/customer-contacts.repository";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

describe("customer contacts (integration)", () => {
  let contacts: CustomerContactsRepository;

  beforeAll(async () => {
    const moduleRef = await createRepositoryTestModule([
      CustomerContactsRepository,
    ]);

    contacts = moduleRef.get(CustomerContactsRepository);
  });

  beforeEach(resetIntegrationDatabase);

  it("keeps one entry per email per customer, archived entries included", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const scope = {
      organizationId: owner.organizationId,
      customerId: owner.customerId,
    };

    const other = await createIntegrationCustomer(
      owner.organizationId,
      owner.userId
    );

    const contact = await contacts.create(scope, {
      name: "Dana",
      email: "dana@acme.test",
      role: "receiving",
    });

    await contacts.update(scope, contact.id, { archivedAt: new Date() });

    await expect(
      contacts.create(scope, {
        name: "Dana again",
        email: "dana@acme.test",
        role: "billing",
      })
    ).rejects.toMatchObject({
      cause: {
        code: "23505",
        constraint: "customer_contacts_customer_email_uidx",
      },
    });

    // Another customer may know the same person.
    await expect(
      contacts.create(
        { ...scope, customerId: other.id },
        { name: "Dana", email: "dana@acme.test", role: "shipping" }
      )
    ).resolves.toMatchObject({ customerId: other.id });
  });

  it("rejects an email that is not stored lowercase", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await expect(
      db.insert(customerContacts).values({
        organizationId: owner.organizationId,
        customerId: owner.customerId,
        name: "Dana",
        email: "Dana@Acme.test",
        role: "other",
      })
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("lists and updates only within the organization and customer", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const intruder = await createIntegrationDeliveryOrganization();

    const scope = {
      organizationId: owner.organizationId,
      customerId: owner.customerId,
    };

    const contact = await contacts.create(scope, {
      name: "Dana",
      email: "dana@acme.test",
      role: "receiving",
    });

    const foreignScope = {
      organizationId: intruder.organizationId,
      customerId: owner.customerId,
    };

    expect(await contacts.list(foreignScope, true)).toEqual([]);

    expect(
      await contacts.update(foreignScope, contact.id, { name: "Hijacked" })
    ).toBeNull();

    expect(await contacts.list(scope, false)).toEqual([
      expect.objectContaining({ id: contact.id, name: "Dana" }),
    ]);
  });
});
