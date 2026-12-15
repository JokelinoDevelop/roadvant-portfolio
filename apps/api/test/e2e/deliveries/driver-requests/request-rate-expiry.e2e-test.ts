import { eq, sql } from "drizzle-orm";
import request from "supertest";

import { driverRequests } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

const hours = (count: number) =>
  new Date(Date.now() + count * 60 * 60_000).toISOString();

describe("delivery rate and request expiry (e2e)", () => {
  let h: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    h = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await h.reset();
  });

  afterAll(async () => {
    await h.app.close();
  });

  const http = () => request(h.app.getHttpServer());

  function sendWithExpiry(
    deliveryId: string,
    email: string,
    expiresAt: string
  ) {
    return http()
      .post(`/api/v1/deliveries/${deliveryId}/requests`)
      .set("Cookie", h.brokerCookie)
      .send({ email, expiresAt });
  }

  it("keeps the rate optional and rejects invalid amounts", async () => {
    const { id } = await h.createDelivery("LOAD-RATE");

    const detail = await http()
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", h.brokerCookie)
      .expect(200);

    expect(detail.body.rateCents).toBeNull();

    await Promise.all(
      [-1, 12.5, "250"].map((rateCents) =>
        http()
          .patch(`/api/v1/deliveries/${id}`)
          .set("Cookie", h.brokerCookie)
          .send({ rateCents })
          .expect(400)
      )
    );

    const updated = await http()
      .patch(`/api/v1/deliveries/${id}`)
      .set("Cookie", h.brokerCookie)
      .send({ rateCents: 245_000 })
      .expect(200);

    expect(updated.body.rateCents).toBe(245_000);
  });

  it("shows rate and expiry only to the addressed driver", async () => {
    const { id } = await h.createDelivery("LOAD-OFFER");

    await http()
      .patch(`/api/v1/deliveries/${id}`)
      .set("Cookie", h.brokerCookie)
      .send({ rateCents: 245_000 })
      .expect(200);

    const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
    await sendWithExpiry(id, "offer@roadvant.test", expiresAt).expect(201);

    const driverCookie = await h.verifiedDriver("offer@roadvant.test");
    const otherCookie = await h.verifiedDriver("other@roadvant.test");

    const inbox = await http()
      .get("/api/v1/driver/requests?view=requests")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(inbox.body.data).toStrictEqual([
      expect.objectContaining({ rateCents: 245_000, expiresAt }),
    ]);

    const otherInbox = await http()
      .get("/api/v1/driver/requests?view=requests")
      .set("Cookie", otherCookie)
      .expect(200);

    expect(otherInbox.body.data).toStrictEqual([]);
  });

  it("drops an expired request from the inbox and refuses to accept it", async () => {
    const { id } = await h.createDelivery("LOAD-EXPIRY");

    await sendWithExpiry(
      id,
      "late@roadvant.test",
      new Date(Date.now() + 60 * 60_000).toISOString()
    ).expect(201);

    // Expire it now; the request was sent earlier, satisfying the send/expiry order.
    await db
      .update(driverRequests)
      .set({
        sentAt: sql`now() - interval '2 hours'`,
        expiresAt: sql`now() - interval '1 second'`,
      })
      .where(eq(driverRequests.deliveryId, id));

    const driverCookie = await h.verifiedDriver("late@roadvant.test");

    const inbox = await http()
      .get("/api/v1/driver/requests?view=requests")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(inbox.body.meta.total).toBe(0);

    const [stored] = await db
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, id));

    await http()
      .post(`/api/v1/driver/requests/${stored?.id}/accept`)
      .set("Cookie", driverCookie)
      .expect(410)
      .expect((response) =>
        expect(response.body.message).toBe("Driver request expired")
      );

    const broker = await http()
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", h.brokerCookie)
      .expect(200);

    expect(broker.body.currentRequest).toMatchObject({
      state: "pending",
      expired: true,
    });
  });

  it("lists only offers expiring within a day under expiring soon, soonest first", async () => {
    const offers = [
      { load: "LOAD-SOON-LATER", expiresAt: hours(20) },
      { load: "LOAD-SOON-FIRST", expiresAt: hours(1) },
      { load: "LOAD-NEXT-WEEK", expiresAt: hours(48) },
    ];

    for (const offer of offers) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Requests are sent in a fixed order.
      const { id } = await h.createDelivery(offer.load);

      // oxlint-disable-next-line eslint/no-await-in-loop -- Requests are sent in a fixed order.
      await sendWithExpiry(id, "soon@roadvant.test", offer.expiresAt).expect(
        201
      );
    }

    const driverCookie = await h.verifiedDriver("soon@roadvant.test");

    const expiring = await http()
      .get("/api/v1/driver/requests?view=expiring_soon")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(
      expiring.body.data.map((item: { loadNumber: string }) => item.loadNumber)
    ).toStrictEqual(["LOAD-SOON-FIRST", "LOAD-SOON-LATER"]);
  });

  it("lets the broker re-offer an expired load to the same driver", async () => {
    const { id } = await h.createDelivery("LOAD-REOFFER");

    await sendWithExpiry(id, "again@roadvant.test", hours(1)).expect(201);

    await db
      .update(driverRequests)
      .set({
        sentAt: sql`now() - interval '2 hours'`,
        expiresAt: sql`now() - interval '1 second'`,
      })
      .where(eq(driverRequests.deliveryId, id));

    await h.send(id, "again@roadvant.test");

    const driverCookie = await h.verifiedDriver("again@roadvant.test");

    const inbox = await http()
      .get("/api/v1/driver/requests?view=requests")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(inbox.body.data).toStrictEqual([
      expect.objectContaining({ loadNumber: "LOAD-REOFFER", expiresAt: null }),
    ]);
  });

  it("refuses an expiry that is not in the future", async () => {
    const { id } = await h.createDelivery("LOAD-PAST");

    await sendWithExpiry(
      id,
      "past@roadvant.test",
      new Date(Date.now() - 1000).toISOString()
    ).expect(400);
  });
});
