import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { deliveries as deliveryRows } from "@/core/database/schemas";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import { DriverRequestsRepository } from "@/deliveries/driver-requests/driver-requests.repository";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

describe("driver requests repository (integration)", () => {
  let moduleRef: TestingModule;
  let deliveries: DeliveriesRepository;
  let requests: DriverRequestsRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveriesRepository,
      DriverRequestsRepository,
    ]);

    deliveries = moduleRef.get(DeliveriesRepository);
    requests = moduleRef.get(DriverRequestsRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("allows a replacement after revoking the active request", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-REQUEST",
    });

    const first = await requests.create(
      delivery.id,
      userId,
      "first@roadvant.test",
      null
    );

    await expect(
      requests.create(delivery.id, userId, "second@roadvant.test", null)
    ).rejects.toMatchObject({ cause: { code: "23505" } });

    await requests.revoke(first.id, userId, new Date());

    const replacement = await requests.create(
      delivery.id,
      userId,
      "second@roadvant.test",
      null
    );

    expect(await requests.findActive(delivery.id)).toMatchObject({
      id: replacement.id,
      email: "second@roadvant.test",
    });
  });

  it("returns update success without exposing revisions and reports missing rows", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-STATUS-UPDATE",
    });

    expect(
      await requests.updateDeliveryStatus(delivery.id, "awaiting_driver")
    ).toBe(true);

    const [awaiting] = await db
      .select({ status: deliveryRows.status })
      .from(deliveryRows)
      .where(eq(deliveryRows.id, delivery.id));

    expect(awaiting?.status).toBe("awaiting_driver");

    expect(await requests.updateDeliveryForDriver(delivery.id, "active")).toBe(
      true
    );

    const [active] = await db
      .select({ status: deliveryRows.status })
      .from(deliveryRows)
      .where(eq(deliveryRows.id, delivery.id));

    expect(active?.status).toBe("active");

    expect(
      await requests.updateDeliveryStatus(randomUUID(), "awaiting_driver")
    ).toBe(false);

    expect(await requests.updateDeliveryForDriver(randomUUID(), "active")).toBe(
      false
    );
  });
});
