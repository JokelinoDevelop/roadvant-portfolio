import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { deliveries, deliveryTrackingLinks } from "@/core/database/schemas";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import {
  generateTrackingLinkToken,
  hashTrackingLinkToken,
} from "@/deliveries/tracking-links/tracking-link-token";
import {
  TrackingLinksRepository,
  VIEW_RECORDING_WINDOW_MS,
} from "@/deliveries/tracking-links/tracking-links.repository";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

describe("tracking links repository (integration)", () => {
  let moduleRef: TestingModule;
  let links: TrackingLinksRepository;
  let deliveryRepository: DeliveriesRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      TrackingLinksRepository,
      DeliveriesRepository,
    ]);

    links = moduleRef.get(TrackingLinksRepository);
    deliveryRepository = moduleRef.get(DeliveriesRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function seedLink(label: string | null = null) {
    const owner = await createIntegrationDeliveryOrganization();

    const delivery = await deliveryRepository.create(
      owner.organizationId,
      owner.userId,
      { customerId: owner.customerId, loadNumber: "LOAD-LINK" }
    );

    const token = generateTrackingLinkToken();

    const link = await links.insert({
      organizationId: owner.organizationId,
      deliveryId: delivery.id,
      label,
      tokenHash: hashTrackingLinkToken(token),
      createdBy: owner.userId,
    });

    return { ...owner, delivery, link, token };
  }

  it("finds an unrevoked link only by its token's hash", async () => {
    const { link, token, delivery } = await seedLink();

    await expect(
      links.findActiveByTokenHash(hashTrackingLinkToken(token))
    ).resolves.toMatchObject({ linkId: link.id, deliveryId: delivery.id });

    await expect(
      links.findActiveByTokenHash(hashTrackingLinkToken("not-the-token"))
    ).resolves.toBeNull();

    // The raw token is never what is stored or matched.
    await expect(links.findActiveByTokenHash(token)).resolves.toBeNull();
  });

  it("stops matching a revoked link and revokes idempotently", async () => {
    const { link, token, delivery, organizationId } = await seedLink("Dock");

    await expect(
      links.revoke(organizationId, delivery.id, link.id)
    ).resolves.toStrictEqual({ label: "Dock" });

    await expect(
      links.findActiveByTokenHash(hashTrackingLinkToken(token))
    ).resolves.toBeNull();

    await expect(
      links.revoke(organizationId, delivery.id, link.id)
    ).resolves.toBe("already-revoked");
  });

  it("does not revoke or list a link through another organization or delivery", async () => {
    const { link, delivery, organizationId } = await seedLink();
    const other = await createIntegrationDeliveryOrganization();

    await expect(
      links.revoke(other.organizationId, delivery.id, link.id)
    ).resolves.toBeNull();

    await expect(
      links.revoke(organizationId, crypto.randomUUID(), link.id)
    ).resolves.toBeNull();

    await expect(
      links.listUnrevoked(other.organizationId, delivery.id)
    ).resolves.toStrictEqual([]);
  });

  it("exposes the delivery's terminal timestamps for the expiry rule", async () => {
    const { token, delivery } = await seedLink();
    const completedAt = new Date("2026-11-01T09:00:00.000Z");

    await db
      .update(deliveries)
      .set({ status: "completed", completedAt })
      .where(eq(deliveries.id, delivery.id));

    await expect(
      links.findActiveByTokenHash(hashTrackingLinkToken(token))
    ).resolves.toMatchObject({ completedAt, cancelledAt: null });
  });

  it("lists unrevoked links oldest first with the token's hash, never the token", async () => {
    const { link, delivery, organizationId, userId } = await seedLink("First");

    const second = await links.insert({
      organizationId,
      deliveryId: delivery.id,
      label: "Second",
      tokenHash: hashTrackingLinkToken(generateTrackingLinkToken()),
      createdBy: userId,
    });

    const listed = await links.listUnrevoked(organizationId, delivery.id);

    expect(listed.map(({ id }) => id)).toStrictEqual([link.id, second.id]);

    expect(Object.keys(listed[0] ?? {}).toSorted()).toStrictEqual([
      "createdAt",
      "id",
      "label",
      "lastViewedAt",
      // Tells a link whose URL can be worked out again from an older one.
      "tokenHash",
      "viewCount",
    ]);
  });

  it("counts a visit once per recording window", async () => {
    const { link } = await seedLink();
    const firstVisit = new Date("2026-11-01T10:00:00.000Z");

    await links.recordView(link.id, firstVisit);
    await links.recordView(link.id, new Date(firstVisit.getTime() + 60_000));

    await links.recordView(
      link.id,
      new Date(firstVisit.getTime() + VIEW_RECORDING_WINDOW_MS + 1000)
    );

    const [stored] = await db
      .select()
      .from(deliveryTrackingLinks)
      .where(eq(deliveryTrackingLinks.id, link.id));

    expect(stored?.viewCount).toBe(2);

    expect(stored?.lastViewedAt).toStrictEqual(
      new Date(firstVisit.getTime() + VIEW_RECORDING_WINDOW_MS + 1000)
    );
  });
});
