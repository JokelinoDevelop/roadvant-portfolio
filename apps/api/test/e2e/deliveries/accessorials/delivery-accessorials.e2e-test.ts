// oxlint-disable eslint/no-await-in-loop -- Each role is exercised in turn against the same charge.
import { randomUUID } from "node:crypto";

import { asc, eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import {
  customers,
  deliveries,
  deliveryAccessorials,
  deliveryStops,
  driverRequests,
  organizations,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import { createMemberSession } from "../../helpers/organization-member";

type SettingsBody = {
  currency: string;
  detentionFreeMinutes: number;
  detentionRateCents: number | null;
  detentionRoundingMinutes: number;
};

type ActionBody = { note?: string; minutes?: number; amountCents?: number };

const listSchema = z.object({
  accessorials: z.array(z.object({ id: z.uuid(), party: z.string() }).loose()),
});

async function foreignDeliveryWithAccessorial() {
  const [owner] = await db
    .select({ createdBy: deliveries.createdBy })
    .from(deliveries)
    .limit(1);

  const [organization] = await db
    .insert(organizations)
    .values({ name: "Foreign Org", slug: "foreign-accessorials" })
    .returning();

  if (!owner || !organization) {
    throw new Error("Missing foreign fixtures");
  }

  const [customer] = await db
    .insert(customers)
    .values({
      name: "Foreign customer",
      organizationId: organization.id,
      createdBy: owner.createdBy,
    })
    .returning();

  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: organization.id,
      customerId: customer?.id ?? "",
      loadNumber: "FOREIGN-1",
      createdBy: owner.createdBy,
      status: "completed",
    })
    .returning();

  const [stop] = await db
    .insert(deliveryStops)
    .values({
      deliveryId: delivery?.id ?? "",
      position: 0,
      type: "dropoff",
      timeZone: "UTC",
    })
    .returning();

  const [accessorial] = await db
    .insert(deliveryAccessorials)
    .values({
      organizationId: organization.id,
      deliveryId: delivery?.id ?? "",
      stopId: stop?.id ?? "",
      kind: "detention",
      minutes: 60,
      rateCents: 5000,
      freeMinutes: 120,
      roundingMinutes: 15,
      ruleSource: "organization",
      waitStartedAt: new Date("2026-11-01T08:00:00Z"),
      waitEndedAt: new Date("2026-11-01T11:00:00Z"),
      amountCents: 5000,
      currency: "USD",
    })
    .returning();

  if (!delivery || !accessorial) {
    throw new Error("Missing foreign accessorial fixture");
  }

  return { deliveryId: delivery.id, accessorialId: accessorial.id };
}

describe("delivery accessorials (e2e)", () => {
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

  const http = () => request(harness.app.getHttpServer());

  function saveSettings(body: SettingsBody, cookie = harness.brokerCookie) {
    return http()
      .put("/api/v1/accessorial-settings")
      .set("Cookie", cookie)
      .send(body);
  }

  function list(deliveryId: string, cookie = harness.brokerCookie) {
    return http()
      .get(`/api/v1/deliveries/${deliveryId}/accessorials`)
      .set("Cookie", cookie);
  }

  function act(
    deliveryId: string,
    accessorialId: string,
    action: "approve" | "waive" | "adjust" | "bill" | "mark-paid",
    body: ActionBody = {},
    cookie = harness.brokerCookie
  ) {
    return http()
      .post(
        `/api/v1/deliveries/${deliveryId}/accessorials/${accessorialId}/${action}`
      )
      .set("Cookie", cookie)
      .send(body);
  }

  /** A delivery whose drop-off waited 3h45m, recorded through the milestone API. */
  async function deliveryWithDetention(
    loadNumber: string,
    carrierTerms?: Record<string, number | null>
  ) {
    await saveSettings({
      currency: "USD",
      detentionFreeMinutes: 120,
      detentionRateCents: 6000,
      detentionRoundingMinutes: 15,
    }).expect(200);

    const created = await harness.createDelivery(loadNumber);

    if (carrierTerms) {
      const carrier = await http()
        .post("/api/v1/carriers")
        .set("Cookie", harness.brokerCookie)
        .send({ name: `${loadNumber} carrier`, ...carrierTerms })
        .expect(201);

      await http()
        .patch(`/api/v1/deliveries/${created.id}`)
        .set("Cookie", harness.brokerCookie)
        .send({ carrierId: carrier.body.id })
        .expect(200);
    }

    await harness.send(created.id, `${randomUUID()}@driver.test`);

    const [, dropoff] = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, created.id))
      .orderBy(asc(deliveryStops.position));

    if (!dropoff) {
      throw new Error("Missing drop-off fixture");
    }

    const milestones = `/api/v1/deliveries/${created.id}/stops/${dropoff.id}/milestones`;

    await http()
      .put(`${milestones}/arrival`)
      .set("Cookie", harness.brokerCookie)
      .send({ value: "2026-11-01T08:00:00.000Z" })
      .expect(200);

    await http()
      .put(`${milestones}/departure`)
      .set("Cookie", harness.brokerCookie)
      .send({ value: "2026-11-01T11:45:00.000Z" })
      .expect(200);

    const response = await list(created.id).expect(200);

    const detention = listSchema
      .parse(response.body)
      .accessorials.find((row) => row.party === "receivable");

    if (!detention) {
      throw new Error("Detention was not calculated");
    }

    return { deliveryId: created.id, stopId: dropoff.id, detention };
  }

  it("lists the calculated detention with each stop's wait and the delivery total", async () => {
    const { deliveryId, stopId, detention } =
      await deliveryWithDetention("ACC-1");

    const response = await list(deliveryId).expect(200);

    expect(response.body).toMatchObject({
      currentRules: {
        freeMinutes: 120,
        rateCents: 6000,
        roundingMinutes: 15,
        currency: "USD",
        source: "organization",
      },
      accessorials: [
        {
          id: detention.id,
          stopId,
          kind: "detention",
          status: "pending",
          minutes: 105,
          amountCents: 10_500,
          currency: "USD",
          waitStartedAt: "2026-11-01T08:00:00.000Z",
          waitEndedAt: "2026-11-01T11:45:00.000Z",
          receiptUrl: null,
        },
      ],
      totals: {
        receivable: [{ currency: "USD", amountCents: 10_500 }],
        payable: [],
      },
    });

    expect(
      z
        .object({ stops: z.array(z.object({ stopId: z.string() }).loose()) })
        .parse(response.body)
        .stops.find((stop) => stop.stopId === stopId)
    ).toMatchObject({
      wait: { waitMinutes: 225, freeMinutes: 120, billableMinutes: 105 },
      presence: null,
    });
  });

  it("approves, then bills, and refuses actions a status does not allow", async () => {
    const { deliveryId, detention } = await deliveryWithDetention("ACC-2");

    await act(deliveryId, detention.id, "bill").expect(409);

    const approved = await act(deliveryId, detention.id, "approve").expect(200);

    expect(approved.body).toMatchObject({
      status: "approved",
      decidedAt: expect.any(String),
    });

    await act(deliveryId, detention.id, "approve").expect(409);

    const billed = await act(deliveryId, detention.id, "bill", {
      note: "Invoice 1042",
    }).expect(200);

    expect(billed.body).toMatchObject({
      status: "billed",
      note: "Invoice 1042",
    });

    await act(deliveryId, detention.id, "waive").expect(409);

    await act(deliveryId, detention.id, "adjust", {
      minutes: 30,
      note: "Late correction",
    }).expect(409);
  });

  it("lets only deciding roles approve, waive or adjust", async () => {
    const { deliveryId, detention } = await deliveryWithDetention("ACC-DECIDE");
    const { organizationId } = harness;

    for (const role of ["dispatcher", "accounting"] as const) {
      const { cookie } = await createMemberSession(
        harness.app,
        organizationId,
        role
      );

      await act(deliveryId, detention.id, "approve", {}, cookie).expect(403);
      await act(deliveryId, detention.id, "waive", {}, cookie).expect(403);

      await act(
        deliveryId,
        detention.id,
        "adjust",
        { minutes: 30, note: "Not allowed" },
        cookie
      ).expect(403);
    }

    const [untouched] = await db
      .select({ status: deliveryAccessorials.status })
      .from(deliveryAccessorials)
      .where(eq(deliveryAccessorials.id, detention.id));

    expect(untouched).toEqual({ status: "pending" });
  });

  it("lets accounting bill and mark paid but not decide or change the delivery", async () => {
    const { deliveryId, detention } = await deliveryWithDetention(
      "ACC-SETTLE",
      { detentionFreeMinutes: 180, detentionRateCents: 5000 }
    );

    const { cookie } = await createMemberSession(
      harness.app,
      harness.organizationId,
      "accounting"
    );

    await act(deliveryId, detention.id, "approve").expect(200);

    const listed = await list(deliveryId, cookie).expect(200);

    const payable = listSchema
      .parse(listed.body)
      .accessorials.find((row) => row.party === "payable");

    if (!payable) {
      throw new Error("Missing payable");
    }

    await act(deliveryId, payable.id, "waive", {}, cookie).expect(403);
    await act(deliveryId, payable.id, "approve").expect(200);

    const billed = await act(
      deliveryId,
      detention.id,
      "bill",
      { note: "Invoice 7" },
      cookie
    ).expect(200);

    expect(billed.body.status).toBe("billed");

    const paid = await act(
      deliveryId,
      payable.id,
      "mark-paid",
      {},
      cookie
    ).expect(200);

    expect(paid.body.status).toBe("paid");

    await http()
      .patch(`/api/v1/deliveries/${deliveryId}`)
      .set("Cookie", cookie)
      .send({ notes: "Not accounting's to edit" })
      .expect(403);
  });

  it("requires a note and exactly one of minutes or amount to adjust", async () => {
    const { deliveryId, detention } = await deliveryWithDetention("ACC-3");

    await act(deliveryId, detention.id, "adjust", { minutes: 60 }).expect(400);

    await act(deliveryId, detention.id, "adjust", {
      minutes: 60,
      note: "   ",
    }).expect(400);

    await act(deliveryId, detention.id, "adjust", {
      minutes: 60,
      amountCents: 100,
      note: "Both",
    }).expect(400);

    const adjusted = await act(deliveryId, detention.id, "adjust", {
      minutes: 60,
      note: "Receiver's log shows 3h wait",
    }).expect(200);

    // The amount follows from the snapshotted $60/h rate.
    expect(adjusted.body).toMatchObject({
      status: "pending",
      minutes: 60,
      amountCents: 6000,
      note: "Receiver's log shows 3h wait",
      adjustedAt: expect.any(String),
    });

    const waived = await act(deliveryId, detention.id, "waive", {
      note: "Customer relationship",
    }).expect(200);

    expect(waived.body).toMatchObject({ status: "waived" });

    const afterWaiver = await list(deliveryId).expect(200);

    expect(afterWaiver.body).toMatchObject({
      totals: { receivable: [], payable: [] },
    });
  });

  it.each([
    [
      "mirrors the approved customer charge without carrier terms",
      {},
      105,
      10_500,
      false,
    ],
    [
      "prices the taps with the carrier's terms before any approval",
      { detentionFreeMinutes: 180, detentionRateCents: 5000 },
      45,
      3750,
      true,
    ],
  ])(
    "detention owed to the carrier %s",
    async (_case, terms, minutes, amountCents, fromTaps) => {
      const { deliveryId, detention } = await deliveryWithDetention(
        `ACC-PAY-${minutes}`,
        terms
      );

      const beforeApproval = await list(deliveryId).expect(200);

      expect(beforeApproval.body.totals.payable).toEqual(
        fromTaps ? [{ currency: "USD", amountCents }] : []
      );

      await act(deliveryId, detention.id, "approve").expect(200);
      // Approving again after a waiver must not owe the carrier twice.
      await act(deliveryId, detention.id, "waive").expect(200);
      await act(deliveryId, detention.id, "approve").expect(200);

      const response = await list(deliveryId).expect(200);

      const payables = z
        .object({
          accessorials: z.array(
            z.object({ id: z.uuid(), party: z.string() }).loose()
          ),
        })
        .parse(response.body)
        .accessorials.filter((row) => row.party === "payable");

      expect(payables).toEqual([
        expect.objectContaining({
          kind: "detention",
          status: "pending",
          sourceAccessorialId: fromTaps ? null : detention.id,
          minutes,
          amountCents,
        }),
      ]);

      expect(response.body.totals).toEqual({
        receivable: [{ currency: "USD", amountCents: 10_500 }],
        payable: [{ currency: "USD", amountCents }],
      });

      const [payable] = payables;

      if (!payable) {
        throw new Error("Missing payable");
      }

      // Payables settle by payment, receivables by billing.
      await act(deliveryId, payable.id, "approve").expect(200);
      await act(deliveryId, payable.id, "bill").expect(409);
      await act(deliveryId, detention.id, "mark-paid").expect(409);

      const paid = await act(deliveryId, payable.id, "mark-paid", {
        note: "Paid with settlement 88",
      }).expect(200);

      expect(paid.body).toMatchObject({ status: "paid", party: "payable" });

      // Owed to the carrier it was created for, whatever the load's carrier is later.
      const [stored] = await db
        .select({ carrierId: deliveryAccessorials.carrierId })
        .from(deliveryAccessorials)
        .where(eq(deliveryAccessorials.id, payable.id));

      const [load] = await db
        .select({ carrierId: deliveries.carrierId })
        .from(deliveries)
        .where(eq(deliveries.id, deliveryId));

      expect(stored?.carrierId).toBe(load?.carrierId);
      expect(stored?.carrierId).toEqual(expect.any(String));
    }
  );

  it("hides detention owed to the carrier from roles that cannot read rates", async () => {
    const { deliveryId, detention } = await deliveryWithDetention(
      "ACC-PAY-HIDDEN",
      {}
    );

    await act(deliveryId, detention.id, "approve").expect(200);

    const { cookie } = await createMemberSession(
      harness.app,
      harness.organizationId,
      "dispatcher"
    );

    const response = await list(deliveryId, cookie).expect(200);

    expect(response.body.accessorials).toEqual([
      expect.objectContaining({ id: detention.id, party: "receivable" }),
    ]);

    expect(response.body.totals.payable).toEqual([]);
    expect(response.body.carrier).toBeNull();
  });

  /** Records a 3h45m wait at the delivery's drop-off through the milestone API. */
  async function recordDropoffWait(
    deliveryId: string,
    cookie = harness.brokerCookie
  ) {
    const [, dropoff] = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, deliveryId))
      .orderBy(asc(deliveryStops.position));

    const milestones = `/api/v1/deliveries/${deliveryId}/stops/${dropoff?.id}/milestones`;

    await http()
      .put(`${milestones}/arrival`)
      .set("Cookie", cookie)
      .send({ value: new Date(Date.now() - 4 * 3_600_000).toISOString() })
      .expect(200);

    await http()
      .put(`${milestones}/departure`)
      .set("Cookie", cookie)
      .send({ value: new Date(Date.now() - 15 * 60_000).toISOString() })
      .expect(200);
  }

  async function createCarrier(body: {
    name: string;
    detentionFreeMinutes?: number;
    detentionRateCents?: number;
  }) {
    const response = await http()
      .post("/api/v1/carriers")
      .set("Cookie", harness.brokerCookie)
      .send(body)
      .expect(201);

    return z.object({ id: z.uuid() }).parse(response.body).id;
  }

  it("owes a carrier with its own terms even when the customer is not charged", async () => {
    await saveSettings({
      currency: "USD",
      detentionFreeMinutes: 120,
      detentionRateCents: null,
      detentionRoundingMinutes: 15,
    }).expect(200);

    const carrierId = await createCarrier({
      name: "Own terms",
      detentionFreeMinutes: 60,
      detentionRateCents: 6000,
    });

    const created = await harness.createDelivery("ACC-NO-CUSTOMER-RATE");

    await http()
      .patch(`/api/v1/deliveries/${created.id}`)
      .set("Cookie", harness.brokerCookie)
      .send({ carrierId })
      .expect(200);

    await harness.send(created.id, `${randomUUID()}@driver.test`);

    await recordDropoffWait(created.id);

    const response = await list(created.id).expect(200);

    // 3h45m waited, 60 free: 165 billable at $60/h; nothing charged to the customer.
    expect(response.body.accessorials).toEqual([
      expect.objectContaining({
        party: "payable",
        carrierId,
        minutes: 165,
        amountCents: 16_500,
        ruleSource: "carrier",
      }),
    ]);
  });

  it("owes the carrier whose driver waited, even after the load changes carrier", async () => {
    await saveSettings({
      currency: "USD",
      detentionFreeMinutes: 120,
      detentionRateCents: 6000,
      detentionRoundingMinutes: 15,
    }).expect(200);

    const firstCarrier = await createCarrier({ name: "First carrier" });
    const secondCarrier = await createCarrier({ name: "Second carrier" });
    const created = await harness.createDelivery("ACC-CARRIER-CHANGE");

    const patch = (body: { carrierId: string }) =>
      http()
        .patch(`/api/v1/deliveries/${created.id}`)
        .set("Cookie", harness.brokerCookie)
        .send(body);

    await patch({ carrierId: firstCarrier }).expect(200);

    const driverEmail = `${randomUUID()}@first-carrier.test`;
    const driverCookie = await harness.verifiedDriver(driverEmail);
    await harness.send(created.id, driverEmail);

    const [driverRequest] = await db
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, created.id));

    await http()
      .post(`/api/v1/driver/requests/${driverRequest?.id}/accept`)
      .set("Cookie", driverCookie)
      .expect(200);

    await recordDropoffWait(created.id);

    // The first carrier's driver leaves; the broker re-tenders to another carrier.
    await http()
      .post(
        `/api/v1/deliveries/${created.id}/requests/${driverRequest?.id}/revoke`
      )
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await patch({ carrierId: secondCarrier }).expect(200);

    const pending = await list(created.id).expect(200);

    const [receivable] = listSchema.parse(pending.body).accessorials;

    await act(created.id, receivable?.id ?? "", "approve").expect(200);

    const response = await list(created.id).expect(200);

    expect(
      response.body.accessorials.filter(
        (row: { party: string }) => row.party === "payable"
      )
    ).toEqual([
      expect.objectContaining({
        carrierId: firstCarrier,
        carrierName: "First carrier",
        amountCents: 10_500,
      }),
    ]);
  });

  it("owes the carrier nothing on a load without a carrier", async () => {
    const { deliveryId, detention } =
      await deliveryWithDetention("ACC-OWN-FLEET");

    await act(deliveryId, detention.id, "approve").expect(200);

    const response = await list(deliveryId).expect(200);
    expect(response.body.accessorials).toHaveLength(1);
    expect(response.body.carrier).toBeNull();
  });

  it("hides another organization's deliveries and charges", async () => {
    const own = await deliveryWithDetention("ACC-OWN");
    const foreign = await foreignDeliveryWithAccessorial();

    await list(foreign.deliveryId).expect(404);

    await act(foreign.deliveryId, foreign.accessorialId, "approve").expect(404);

    // A foreign charge id under the broker's own delivery is missing too.
    await act(own.deliveryId, foreign.accessorialId, "approve").expect(404);

    const [untouched] = await db
      .select({ status: deliveryAccessorials.status })
      .from(deliveryAccessorials)
      .where(eq(deliveryAccessorials.id, foreign.accessorialId));

    expect(untouched).toEqual({ status: "pending" });
  });

  it("requires organization membership to read or decide", async () => {
    const { deliveryId, detention } = await deliveryWithDetention("ACC-PERM");

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await list(deliveryId, outsiderCookie).expect(403);

    await act(deliveryId, detention.id, "approve", {}, outsiderCookie).expect(
      403
    );

    await saveSettings(
      {
        currency: "EUR",
        detentionFreeMinutes: 60,
        detentionRateCents: 1,
        detentionRoundingMinutes: 15,
      },
      outsiderCookie
    ).expect(403);
  });

  it("returns the defaults until saved and validates the settings", async () => {
    await http()
      .get("/api/v1/accessorial-settings")
      .set("Cookie", harness.brokerCookie)
      .expect(200, {
        currency: "USD",
        detentionFreeMinutes: 120,
        detentionRateCents: null,
        detentionRoundingMinutes: 15,
      });

    await saveSettings({
      currency: "usd",
      detentionFreeMinutes: 120,
      detentionRateCents: 5000,
      detentionRoundingMinutes: 15,
    }).expect(400);

    await saveSettings({
      currency: "USD",
      detentionFreeMinutes: 120,
      detentionRateCents: 5000,
      detentionRoundingMinutes: 7,
    }).expect(400);
  });
});
