import { TransactionHost } from "@nestjs-cls/transactional";
import type { TestingModule } from "@nestjs/testing";

import {
  CarrierArchivedException,
  CarrierBlockedException,
  CarrierNotFoundException,
} from "@/carriers/carrier.exceptions";
import { CarriersRepository } from "@/carriers/carriers.repository";
import { CarriersService } from "@/carriers/carriers.service";
import { CarrierPolicy } from "@/carriers/policies/carrier.policy";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { carriers, deliveries, driverRequests } from "@/core/database/schemas";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";
import { DeliveryCarrierService } from "@/deliveries/delivery/delivery-carrier.service";
import {
  DeliveryCarrierChangeRequiresRevokeException,
  DeliveryCarrierLockedByAssignmentException,
} from "@/deliveries/delivery/delivery.exceptions";
import { DriverRequestsRepository } from "@/deliveries/driver-requests/driver-requests.repository";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

async function fixture() {
  const owner = await createIntegrationDeliveryOrganization();

  async function carrier(
    name: string,
    extra: Partial<typeof carriers.$inferInsert> = {}
  ) {
    const [row] = await db
      .insert(carriers)
      .values({
        name,
        organizationId: owner.organizationId,
        createdBy: owner.userId,
        ...extra,
      })
      .returning();

    return row?.id ?? "";
  }

  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: owner.organizationId,
      customerId: owner.customerId,
      loadNumber: "CHANGE-1",
      createdBy: owner.userId,
      status: "awaiting_driver",
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  const request = (state: "pending" | "accepted" | "declined") =>
    db.insert(driverRequests).values({
      deliveryId: delivery.id,
      email: "driver@carrier.test",
      senderId: owner.userId,
      state,
      acceptedBy: state === "accepted" ? owner.userId : undefined,
      matchedUserId: state === "accepted" ? owner.userId : undefined,
    });

  return { owner, carrier, delivery, request };
}

describe("delivery carrier change rules (integration)", () => {
  let moduleRef: TestingModule;
  let service: DeliveryCarrierService;
  let host: TransactionHost<DrizzleTransactionAdapter>;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      CarriersRepository,
      CarriersService,
      CarrierPolicy,
      DriverRequestsRepository,
      ActivityWriterRepository,
      DeliveryCarrierService,
    ]);

    service = moduleRef.get(DeliveryCarrierService);
    host = moduleRef.get(TransactionHost);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  const change = (
    organizationId: string,
    deliveryId: string,
    carrierId: string | null
  ) =>
    host.withTransaction(() =>
      service.assertCarrierChange(organizationId, deliveryId, carrierId)
    );

  it("allows a change with no active request, including after a decline", async () => {
    const { owner, carrier, delivery, request } = await fixture();
    await request("declined");

    // The locked carrier comes back so its terms can be copied onto the load.
    await expect(
      change(owner.organizationId, delivery.id, await carrier("Next"))
    ).resolves.toMatchObject({ name: "Next" });

    await expect(
      change(owner.organizationId, delivery.id, null)
    ).resolves.toBeNull();
  });

  it("rejects a change while a request is pending, even to no carrier", async () => {
    const { owner, carrier, delivery, request } = await fixture();
    await request("pending");

    await expect(
      change(owner.organizationId, delivery.id, await carrier("Next"))
    ).rejects.toBeInstanceOf(DeliveryCarrierChangeRequiresRevokeException);

    await expect(
      change(owner.organizationId, delivery.id, null)
    ).rejects.toBeInstanceOf(DeliveryCarrierChangeRequiresRevokeException);
  });

  it("rejects a change once a driver accepted", async () => {
    const { owner, carrier, delivery, request } = await fixture();
    await request("accepted");

    await expect(
      change(owner.organizationId, delivery.id, await carrier("Next"))
    ).rejects.toBeInstanceOf(DeliveryCarrierLockedByAssignmentException);
  });

  it("refuses blocked, archived and foreign carriers", async () => {
    const { owner, carrier, delivery } = await fixture();
    const other = await createIntegrationDeliveryOrganization();

    const [foreign] = await db
      .insert(carriers)
      .values({
        name: "Foreign",
        organizationId: other.organizationId,
        createdBy: other.userId,
      })
      .returning();

    await expect(
      change(
        owner.organizationId,
        delivery.id,
        await carrier("Blocked", { status: "blocked" })
      )
    ).rejects.toBeInstanceOf(CarrierBlockedException);

    await expect(
      change(
        owner.organizationId,
        delivery.id,
        await carrier("Archived", { archivedAt: new Date() })
      )
    ).rejects.toBeInstanceOf(CarrierArchivedException);

    await expect(
      change(owner.organizationId, delivery.id, foreign?.id ?? "")
    ).rejects.toBeInstanceOf(CarrierNotFoundException);
  });
});
