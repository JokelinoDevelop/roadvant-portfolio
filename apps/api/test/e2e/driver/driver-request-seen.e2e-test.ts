import type { sendDriverRequestMail } from "@roadvant/email";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { deliveries } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

const listRowSchema = z.object({
  id: z.uuid(),
  isUnseen: z.boolean(),
  equipmentType: z.string().nullable(),
  rateCents: z.number().nullable(),
  ratePerMileCents: z.number().nullable(),
  sentAt: z.iso.datetime(),
});

describe("driver request seen state (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  async function listRows(cookie: string) {
    const response = await request(harness.app.getHttpServer())
      .get("/api/v1/driver/requests")
      .set("Cookie", cookie)
      .expect(200);

    return z.array(listRowSchema).parse(response.body.data);
  }

  async function sentRequest(loadNumber: string, email: string) {
    const delivery = await harness.createDelivery(loadNumber);
    const sent = await harness.send(delivery.id, email);

    return {
      deliveryId: delivery.id,
      requestId: z.uuid().parse(sent.body.request.id),
    };
  }

  it("marks a request seen once and keeps the first time on repeat calls", async () => {
    const email = "seen-driver@roadvant.test";
    const driver = await harness.verifiedDriver(email);
    const { deliveryId, requestId } = await sentRequest("SEEN-1", email);

    await db
      .update(deliveries)
      .set({ equipmentType: "reefer", rateCents: 250_000 })
      .where(eq(deliveries.id, deliveryId));

    expect(await listRows(driver)).toEqual([
      expect.objectContaining({
        id: requestId,
        isUnseen: true,
        equipmentType: "reefer",
        rateCents: 250_000,
        // No routed distance yet, so no per-mile rate.
        ratePerMileCents: null,
      }),
    ]);

    const first = await request(harness.app.getHttpServer())
      .post(`/api/v1/driver/requests/${requestId}/seen`)
      .set("Cookie", driver)
      .expect(200);

    const seenAt = z.iso.datetime().parse(first.body.seenAt);

    await request(harness.app.getHttpServer())
      .post(`/api/v1/driver/requests/${requestId}/seen`)
      .set("Cookie", driver)
      .expect(200)
      .expect({ seenAt });

    expect(await listRows(driver)).toEqual([
      expect.objectContaining({ id: requestId, isUnseen: false }),
    ]);
  });

  it("hides another driver's request and leaves it unseen", async () => {
    const email = "owner-driver@roadvant.test";
    const owner = await harness.verifiedDriver(email);
    const stranger = await harness.verifiedDriver("stranger@roadvant.test");
    const { requestId } = await sentRequest("SEEN-2", email);

    await request(harness.app.getHttpServer())
      .post(`/api/v1/driver/requests/${requestId}/seen`)
      .set("Cookie", stranger)
      .expect(404);

    await request(harness.app.getHttpServer())
      .post(`/api/v1/driver/requests/${requestId}/seen`)
      .expect(401);

    expect(await listRows(owner)).toEqual([
      expect.objectContaining({ id: requestId, isUnseen: true }),
    ]);
  });

  it("does not report accepted work as unseen", async () => {
    const email = "accepting-driver@roadvant.test";
    const driver = await harness.verifiedDriver(email);
    const { requestId } = await sentRequest("SEEN-3", email);

    await request(harness.app.getHttpServer())
      .post(`/api/v1/driver/requests/${requestId}/accept`)
      .set("Cookie", driver)
      .expect(200);

    expect(await listRows(driver)).toEqual([
      expect.objectContaining({ id: requestId, isUnseen: false }),
    ]);
  });
});
