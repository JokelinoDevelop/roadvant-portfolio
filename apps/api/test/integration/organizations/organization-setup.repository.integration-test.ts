import type { TestingModule } from "@nestjs/testing";

import {
  carriers,
  customers,
  deliveries,
  driverRequests,
  invitations,
  members,
  rosterDrivers,
  users,
} from "@/core/database/schemas";
import { OrganizationSetupRepository } from "@/organizations/setup/organization-setup.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

type Organization = Awaited<ReturnType<typeof createIntegrationOrganization>>;

const nothingDone = {
  dismissedAt: null,
  hasCarrierOrDriver: false,
  hasCustomer: false,
  hasDelivery: false,
  hasDriverRequest: false,
  hasTeammate: false,
  latestDeliveryId: null,
};

async function createOrganizationWithOwner() {
  const organization = await createIntegrationOrganization();

  await db.insert(members).values({
    organizationId: organization.organizationId,
    role: "owner",
    userId: organization.userId,
  });

  return organization;
}

async function createDelivery(
  { organizationId, userId }: Organization,
  customerId: string,
  loadNumber: string,
  createdAt: Date
) {
  const [delivery] = await db
    .insert(deliveries)
    .values({
      createdAt,
      createdBy: userId,
      customerId,
      loadNumber,
      organizationId,
    })
    .returning({ id: deliveries.id });

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  return delivery.id;
}

/** Completes every setup step for the organization. */
async function completeSetup(organization: Organization) {
  const { organizationId, userId } = organization;
  const customer = await createIntegrationCustomer(organizationId, userId);

  await db
    .insert(carriers)
    .values({ createdBy: userId, name: "Lone Star", organizationId });

  const deliveryId = await createDelivery(
    organization,
    customer.id,
    "LOAD-1",
    new Date("2026-11-01T12:00:00Z")
  );

  await db.insert(driverRequests).values({
    deliveryId,
    email: "driver@roadvant.test",
    senderId: userId,
  });

  await db.insert(invitations).values({
    email: "teammate@roadvant.test",
    expiresAt: new Date("2026-12-01T12:00:00Z"),
    inviterId: userId,
    organizationId,
  });

  return { customerId: customer.id, deliveryId };
}

describe("organization setup progress (integration)", () => {
  let moduleRef: TestingModule;
  let repository: OrganizationSetupRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([OrganizationSetupRepository]);
    repository = moduleRef.get(OrganizationSetupRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("reports no step done for an organization with only its owner", async () => {
    const organization = await createOrganizationWithOwner();

    await expect(
      repository.findProgress(organization.organizationId, ALL_CUSTOMERS_SCOPE)
    ).resolves.toStrictEqual(nothingDone);
  });

  it("ignores every record that belongs to another organization", async () => {
    const organization = await createOrganizationWithOwner();
    const other = await createOrganizationWithOwner();

    await completeSetup(other);
    await repository.dismissGuide(other.organizationId, new Date());

    await expect(
      repository.findProgress(organization.organizationId, ALL_CUSTOMERS_SCOPE)
    ).resolves.toStrictEqual(nothingDone);
  });

  it("marks each step done once its record exists, archived ones included", async () => {
    const organization = await createOrganizationWithOwner();
    const { customerId, deliveryId } = await completeSetup(organization);

    await db.update(customers).set({ archivedAt: new Date() });
    await db.update(carriers).set({ archivedAt: new Date() });

    const newerDeliveryId = await createDelivery(
      organization,
      customerId,
      "LOAD-2",
      new Date("2026-11-02T12:00:00Z")
    );

    expect(newerDeliveryId).not.toBe(deliveryId);

    await expect(
      repository.findProgress(organization.organizationId, ALL_CUSTOMERS_SCOPE)
    ).resolves.toStrictEqual({
      dismissedAt: null,
      hasCarrierOrDriver: true,
      hasCustomer: true,
      hasDelivery: true,
      hasDriverRequest: true,
      hasTeammate: true,
      latestDeliveryId: newerDeliveryId,
    });
  });

  it("counts a roster driver as the carrier step for a fleet without carriers", async () => {
    const organization = await createIntegrationOrganization();

    await db.insert(rosterDrivers).values({
      organizationId: organization.organizationId,
      createdBy: organization.userId,
      name: "Maya Patel",
      email: "maya@setup.test",
    });

    await expect(
      repository.findProgress(organization.organizationId, ALL_CUSTOMERS_SCOPE)
    ).resolves.toStrictEqual({ ...nothingDone, hasCarrierOrDriver: true });
  });

  it("counts a second member as a teammate", async () => {
    const { organizationId } = await createOrganizationWithOwner();

    const [teammate] = await db
      .insert(users)
      .values({ email: "teammate@roadvant.test", name: "Teammate" })
      .returning({ id: users.id });

    if (!teammate) {
      throw new Error("Teammate fixture was not created");
    }

    await db
      .insert(members)
      .values({ organizationId, role: "dispatcher", userId: teammate.id });

    await expect(
      repository.findProgress(organizationId, ALL_CUSTOMERS_SCOPE)
    ).resolves.toMatchObject({ hasTeammate: true });
  });

  it("keeps the teammate step done after its only invitation is declined", async () => {
    const { organizationId, userId } = await createOrganizationWithOwner();

    await db.insert(invitations).values({
      email: "declined@roadvant.test",
      expiresAt: new Date("2026-12-01T12:00:00Z"),
      inviterId: userId,
      organizationId,
      status: "rejected",
    });

    await expect(
      repository.findProgress(organizationId, ALL_CUSTOMERS_SCOPE)
    ).resolves.toMatchObject({ hasTeammate: true });
  });

  it("keeps the first dismissal when the guide is dismissed again", async () => {
    const { organizationId } = await createOrganizationWithOwner();
    const firstDismissal = new Date("2026-11-16T10:00:00.000Z");

    await repository.dismissGuide(organizationId, firstDismissal);

    await repository.dismissGuide(
      organizationId,
      new Date("2026-11-17T10:00:00.000Z")
    );

    await expect(
      repository.findProgress(organizationId, ALL_CUSTOMERS_SCOPE)
    ).resolves.toMatchObject({ dismissedAt: firstDismissal });
  });
});
