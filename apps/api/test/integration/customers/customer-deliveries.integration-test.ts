import { TransactionHost } from "@nestjs-cls/transactional";
import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { customers, deliveries, organizations } from "@/core/database/schemas";
import { CustomersRepository } from "@/customers/customers.repository";
import { CustomersService } from "@/customers/customers.service";
import { CustomerPolicy } from "@/customers/policies/customer.policy";
import { TeamActivityRepository } from "@/teams/activity/team-activity.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";
import { NewCustomerTeamsPolicy } from "@/teams/policies/new-customer-teams.policy";
import { TeamsRepository } from "@/teams/teams.repository";
import { TeamsService } from "@/teams/teams.service";

import { db } from "../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

// Explicit gates coordinate open transactions without sleeps.
function deferred() {
  let complete: () => void;

  // oxlint-disable-next-line promise/avoid-new -- A transaction coordination gate needs an externally resolved promise.
  const promise = new Promise<void>((resolve) => {
    complete = resolve;
  });

  return { promise, resolve: () => complete() };
}

describe("customer delivery database boundary", () => {
  let moduleRef: TestingModule;
  let service: CustomersService;
  let host: TransactionHost<DrizzleTransactionAdapter>;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      CustomersRepository,
      CustomersService,
      CustomerPolicy,
      TeamsService,
      TeamsRepository,
      TeamActivityRepository,
      NewCustomerTeamsPolicy,
    ]);

    service = moduleRef.get(CustomersService);
    host = moduleRef.get(TransactionHost);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("requires tenant-owned customers, prevents individual deletion and allows organization cascade", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    const values = {
      organizationId: owner.organizationId,
      createdBy: owner.userId,
      loadNumber: "LOAD",
      customerId: owner.customerId,
    };

    await expect(
      db.execute(
        sql`INSERT INTO deliveries (organization_id, created_by, load_number, customer_id) VALUES (${owner.organizationId}, ${owner.userId}, 'NULL', NULL)`
      )
    ).rejects.toMatchObject({ cause: { code: "23502" } });

    await expect(
      db.insert(deliveries).values({ ...values, customerId: other.customerId })
    ).rejects.toMatchObject({ cause: { code: "23503" } });

    await db.insert(deliveries).values(values);

    await expect(
      db.delete(customers).where(eq(customers.id, owner.customerId))
    ).rejects.toMatchObject({ cause: { code: "23503" } });

    await db
      .delete(organizations)
      .where(eq(organizations.id, owner.organizationId));

    expect(await db.select().from(deliveries)).toEqual([]);

    expect(
      await db
        .select()
        .from(customers)
        .where(eq(customers.organizationId, owner.organizationId))
    ).toEqual([]);
  });

  it("holds the assignment lock through insertion and serializes subsequent archive", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const locked = deferred();
    const release = deferred();

    const assignment = host.withTransaction(async () => {
      await service.lockCustomerAndValidateForDelivery(
        owner.organizationId,
        owner.customerId,
        ALL_CUSTOMERS_SCOPE
      );

      locked.resolve();
      await release.promise;

      await host.tx.insert(deliveries).values({
        organizationId: owner.organizationId,
        createdBy: owner.userId,
        customerId: owner.customerId,
        loadNumber: "LOCKED",
      });
    });

    await locked.promise;

    try {
      await expect(
        db.transaction((tx) =>
          tx
            .select()
            .from(customers)
            .where(eq(customers.id, owner.customerId))
            .for("update", { noWait: true })
        )
      ).rejects.toMatchObject({ cause: { code: "55P03" } });
    } finally {
      release.resolve();
    }

    await assignment;
    await service.archive(owner.organizationId, owner.customerId);
    expect(await db.select().from(deliveries)).toHaveLength(1);
  });

  it("rejects assignment after an archive transaction commits first", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const locked = deferred();
    const release = deferred();

    const archive = db.transaction(async (tx) => {
      await tx
        .update(customers)
        .set({ archivedAt: new Date() })
        .where(eq(customers.id, owner.customerId));

      locked.resolve();
      await release.promise;
    });

    await locked.promise;

    const assignment = host.withTransaction(() =>
      service.lockCustomerAndValidateForDelivery(
        owner.organizationId,
        owner.customerId,
        ALL_CUSTOMERS_SCOPE
      )
    );

    // The archive holds the row while the assignment begins; release only after both transactions exist.
    release.resolve();
    await archive;
    await expect(assignment).rejects.toMatchObject({ status: 409 });
    expect(await db.select().from(deliveries)).toEqual([]);
  });
});
