import request from "supertest";
import { z } from "zod";

import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import { createMemberSession } from "../../helpers/organization-member";

const detailSchema = z
  .object({
    id: z.uuid(),
    currentRequest: z.object({ id: z.uuid() }).loose().nullable(),
  })
  .loose();

describe("delivery carriers (e2e)", () => {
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

  async function createCarrier(name: string) {
    const response = await http()
      .post("/api/v1/carriers")
      .set("Cookie", harness.brokerCookie)
      .send({ name })
      .expect(201);

    return z.object({ id: z.uuid() }).parse(response.body).id;
  }

  type DeliveryPatch = {
    carrierId?: string | null;
    rateCents?: number;
    carrierRateCents?: number;
  };

  function patchDelivery(deliveryId: string, body: DeliveryPatch) {
    return http()
      .patch(`/api/v1/deliveries/${deliveryId}`)
      .set("Cookie", harness.brokerCookie)
      .send(body);
  }

  async function detail(deliveryId: string) {
    const response = await http()
      .get(`/api/v1/deliveries/${deliveryId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    return detailSchema.parse(response.body);
  }

  async function activityKinds(
    deliveryId: string,
    cookie = harness.brokerCookie
  ) {
    const response = await http()
      .get(`/api/v1/deliveries/${deliveryId}/activity?pageSize=50`)
      .set("Cookie", cookie)
      .expect(200);

    return z
      .object({ data: z.array(z.object({ kind: z.string() }).loose()) })
      .parse(response.body).data;
  }

  /** A delivery of `carrierId` whose request `driverEmail` accepted. */
  async function acceptedDelivery(loadNumber: string, driverEmail: string) {
    const carrierId = await createCarrier(`${loadNumber} carrier`);
    const delivery = await harness.createDelivery(loadNumber);
    await patchDelivery(delivery.id, { carrierId }).expect(200);
    const driverCookie = await harness.verifiedDriver(driverEmail);
    await harness.send(delivery.id, driverEmail);
    const { currentRequest } = await detail(delivery.id);

    if (!currentRequest) {
      throw new Error("Request was not sent");
    }

    await http()
      .post(`/api/v1/driver/requests/${currentRequest.id}/accept`)
      .set("Cookie", driverCookie)
      .expect(200);

    return {
      carrierId,
      deliveryId: delivery.id,
      requestId: currentRequest.id,
      driverCookie,
    };
  }

  it("refuses blocked and archived carriers for new assignments but keeps existing ones", async () => {
    const carrierId = await createCarrier("Soon blocked");
    const assigned = await harness.createDelivery("CAR-1");
    await patchDelivery(assigned.id, { carrierId }).expect(200);

    await http()
      .post(`/api/v1/carriers/${carrierId}/block`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    const other = await harness.createDelivery("CAR-2");
    const blocked = await patchDelivery(other.id, { carrierId }).expect(409);
    expect(blocked.body.message).toContain("Blocked");

    const archivedId = await createCarrier("Archived");

    await http()
      .post(`/api/v1/carriers/${archivedId}/archive`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await patchDelivery(other.id, { carrierId: archivedId }).expect(409);

    // The existing load keeps its carrier and can still be edited otherwise.
    const kept = await patchDelivery(assigned.id, {
      carrierRateCents: 150_000,
    }).expect(200);

    expect(kept.body.carrier).toMatchObject({
      id: carrierId,
      status: "blocked",
    });
  });

  it("rejects a carrier change while a request is pending or accepted", async () => {
    const carrierId = await createCarrier("First");
    const replacementId = await createCarrier("Replacement");
    const delivery = await harness.createDelivery("CAR-3");
    await patchDelivery(delivery.id, { carrierId }).expect(200);
    await harness.send(delivery.id, "pending.driver@carrier.test");

    const pending = await patchDelivery(delivery.id, {
      carrierId: replacementId,
    }).expect(409);

    expect(pending.body.message).toContain("Revoke the pending driver request");
    await patchDelivery(delivery.id, { carrierId: null }).expect(409);

    const { currentRequest } = await detail(delivery.id);

    await http()
      .post(
        `/api/v1/deliveries/${delivery.id}/requests/${currentRequest?.id}/revoke`
      )
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    const changed = await patchDelivery(delivery.id, {
      carrierId: replacementId,
    }).expect(200);

    expect(changed.body.carrier).toMatchObject({ id: replacementId });

    const accepted = await acceptedDelivery(
      "CAR-4",
      "accepted.driver@carrier.test"
    );

    await patchDelivery(accepted.deliveryId, {
      carrierId: replacementId,
    }).expect(409);

    const events = await activityKinds(delivery.id);

    const carrierEvents = events.filter((event) => event.kind === "carrier");

    expect(carrierEvents).toEqual([
      expect.objectContaining({
        carrierName: "Replacement",
        previousCarrierName: "First",
      }),
      expect.objectContaining({
        carrierName: "First",
        previousCarrierName: null,
      }),
    ]);
  });

  it("lets only the assigned driver set truck and trailer numbers on an accepted load", async () => {
    const { deliveryId, requestId, driverCookie } = await acceptedDelivery(
      "CAR-5",
      "assigned.driver@carrier.test"
    );

    const equipment = `/api/v1/driver/deliveries/${requestId}/equipment`;

    const stranger = await harness.verifiedDriver("stranger@carrier.test");

    await http()
      .put(equipment)
      .set("Cookie", stranger)
      .send({ truckNumber: "T-1", trailerNumber: "TR-1" })
      .expect(404);

    const saved = await http()
      .put(equipment)
      .set("Cookie", driverCookie)
      .send({ truckNumber: " T-42 ", trailerNumber: "53-8812" })
      .expect(200);

    expect(saved.body).toMatchObject({
      truckNumber: "T-42",
      trailerNumber: "53-8812",
    });

    const brokerView = await http()
      .get(`/api/v1/deliveries/${deliveryId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(brokerView.body).toMatchObject({
      truckNumber: "T-42",
      trailerNumber: "53-8812",
    });

    expect(await activityKinds(deliveryId)).toContainEqual(
      expect.objectContaining({
        kind: "equipment_numbers",
        changedBy: "driver",
        truckNumber: "T-42",
      })
    );

    // A pending offer is not the driver's assignment yet.
    const offered = await harness.createDelivery("CAR-6");
    const offeredCookie = await harness.verifiedDriver("offered@carrier.test");
    await harness.send(offered.id, "offered@carrier.test");
    const { currentRequest } = await detail(offered.id);

    await http()
      .put(`/api/v1/driver/deliveries/${currentRequest?.id}/equipment`)
      .set("Cookie", offeredCookie)
      .send({ truckNumber: "T-9", trailerNumber: null })
      .expect(404);
  });

  it("shows a carrier's driver the carrier rate, never the customer rate", async () => {
    const { deliveryId, requestId, driverCookie } = await acceptedDelivery(
      "CAR-8",
      "paid.driver@carrier.test"
    );

    const driverRate = async () => {
      const detailResponse = await http()
        .get(`/api/v1/driver/deliveries/${requestId}`)
        .set("Cookie", driverCookie)
        .expect(200);

      const listResponse = await http()
        .get("/api/v1/driver/deliveries")
        .set("Cookie", driverCookie)
        .expect(200);

      return {
        detail: detailResponse.body.rateCents,
        list: listResponse.body.data[0]?.rateCents,
        carrierName: detailResponse.body.carrierName,
      };
    };

    await patchDelivery(deliveryId, { rateCents: 250_000 }).expect(200);

    expect(await driverRate()).toEqual({
      detail: null,
      list: null,
      carrierName: "CAR-8 carrier",
    });

    await patchDelivery(deliveryId, { carrierRateCents: 210_000 }).expect(200);

    expect(await driverRate()).toMatchObject({
      detail: 210_000,
      list: 210_000,
    });
  });

  it("clears truck and trailer when the carrier changes", async () => {
    const first = await createCarrier("Before");
    const second = await createCarrier("After");
    const delivery = await harness.createDelivery("CAR-9");
    await patchDelivery(delivery.id, { carrierId: first }).expect(200);

    await http()
      .patch(`/api/v1/deliveries/${delivery.id}`)
      .set("Cookie", harness.brokerCookie)
      .send({ truckNumber: "T-1", trailerNumber: "TR-1" })
      .expect(200);

    const changed = await patchDelivery(delivery.id, {
      carrierId: second,
    }).expect(200);

    expect(changed.body).toMatchObject({
      truckNumber: null,
      trailerNumber: null,
    });
  });

  it("clears the carrier rate on a carrier change unless the same edit sends one", async () => {
    const first = await createCarrier("Rate first");
    const second = await createCarrier("Rate second");
    const delivery = await harness.createDelivery("CAR-10");

    await patchDelivery(delivery.id, {
      carrierId: first,
      carrierRateCents: 180_000,
    }).expect(200);

    const changed = await patchDelivery(delivery.id, {
      carrierId: second,
    }).expect(200);

    expect(changed.body).toMatchObject({
      carrier: { id: second },
      carrierRateCents: null,
    });

    const stored = await http()
      .get(`/api/v1/deliveries/${delivery.id}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(stored.body).toMatchObject({ carrierRateCents: null });

    const repriced = await patchDelivery(delivery.id, {
      carrierId: first,
      carrierRateCents: 175_000,
    }).expect(200);

    expect(repriced.body).toMatchObject({
      carrier: { id: first },
      carrierRateCents: 175_000,
    });
  });

  it("hides carrier rate and margin from roles that cannot read rates", async () => {
    const carrierId = await createCarrier("Paid carrier");
    const delivery = await harness.createDelivery("CAR-7");

    const managed = await patchDelivery(delivery.id, {
      carrierId,
      rateCents: 250_000,
      carrierRateCents: 210_000,
    }).expect(200);

    expect(managed.body).toMatchObject({
      carrierRateCents: 210_000,
      marginCents: 40_000,
    });

    const { cookie } = await createMemberSession(
      harness.app,
      harness.organizationId,
      "dispatcher"
    );

    const view = await http()
      .get(`/api/v1/deliveries/${delivery.id}`)
      .set("Cookie", cookie)
      .expect(200);

    expect(view.body).toMatchObject({
      rateCents: 250_000,
      carrier: { id: carrierId },
      carrierRateCents: null,
      marginCents: null,
    });

    const list = await http()
      .get("/api/v1/deliveries")
      .set("Cookie", cookie)
      .expect(200);

    expect(list.body.data[0]).toMatchObject({
      carrierRateCents: null,
      marginCents: null,
    });

    const events = await activityKinds(delivery.id, cookie);
    const kinds = events.map((event) => event.kind);

    expect(kinds).toContain("carrier");
    expect(kinds).not.toContain("carrier_rate");
  });
});
