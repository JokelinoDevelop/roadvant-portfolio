import type { sendDriverRequestMail } from "@roadvant/email";
import request from "supertest";
import { z } from "zod";

import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

describe("driver visibility after dispatcher changes (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it("removes reassigned and declined work while retaining decision conflicts", async () => {
    const { app, createDelivery, send, verifiedDriver } = harness;
    const firstEmail = "visibility-first@roadvant.test";
    const secondEmail = "visibility-second@roadvant.test";
    const firstDriver = await verifiedDriver(firstEmail);
    const secondDriver = await verifiedDriver(secondEmail);
    const delivery = await createDelivery("VISIBILITY-REASSIGN");
    const sent = await send(delivery.id, firstEmail);
    const firstId = z.uuid().parse(sent.body.request.id);

    await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${firstId}`)
      .set("Cookie", secondDriver)
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${firstId}/accept`)
      .set("Cookie", secondDriver)
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${firstId}/accept`)
      .set("Cookie", firstDriver)
      .expect(200);

    const replacement = await send(delivery.id, secondEmail);
    const secondId = z.uuid().parse(replacement.body.request.id);

    await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${firstId}`)
      .set("Cookie", firstDriver)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/driver/deliveries/${firstId}`)
      .set("Cookie", firstDriver)
      .expect(404);

    const formerDriverList = await request(app.getHttpServer())
      .get("/api/v1/driver/deliveries")
      .set("Cookie", firstDriver)
      .expect(200);

    expect(formerDriverList.body.meta.total).toBe(0);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${firstId}/accept`)
      .set("Cookie", firstDriver)
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${secondId}/decline`)
      .set("Cookie", secondDriver)
      .expect(200)
      .expect({ state: "declined" });

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${secondId}/decline`)
      .set("Cookie", secondDriver)
      .expect(409);

    await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${secondId}`)
      .set("Cookie", secondDriver)
      .expect(404);

    const declinedList = await request(app.getHttpServer())
      .get("/api/v1/driver/requests")
      .set("Cookie", secondDriver)
      .expect(200);

    expect(declinedList.body.meta.total).toBe(0);
  });
});
