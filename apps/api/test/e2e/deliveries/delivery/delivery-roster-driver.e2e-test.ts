import request from "supertest";
import { z } from "zod";

import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

const detailSchema = z
  .object({
    id: z.uuid(),
    customer: z.object({ id: z.uuid() }).loose(),
    rosterDriver: z
      .object({ id: z.uuid(), name: z.string() })
      .loose()
      .nullable(),
    truckNumber: z.string().nullable(),
    trailerNumber: z.string().nullable(),
    currentRequest: z
      .object({ id: z.uuid(), email: z.string(), state: z.string() })
      .loose()
      .nullable(),
    status: z.string(),
  })
  .loose();

const availabilitySchema = z
  .object({
    availability: z.object({
      status: z.string(),
      delivery: z.object({ id: z.uuid() }).loose().nullable(),
      lastLocationAt: z.string().nullable(),
    }),
  })
  .loose();

describe("delivery roster drivers (e2e)", () => {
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

  async function createRosterDriver(
    name: string,
    email: string,
    equipment: { truckNumber?: string; trailerNumber?: string } = {}
  ) {
    const response = await http()
      .post("/api/v1/roster-drivers")
      .set("Cookie", harness.brokerCookie)
      .send({ name, email, ...equipment })
      .expect(201);

    return z.object({ id: z.uuid() }).parse(response.body).id;
  }

  async function createCarrier(name: string) {
    const response = await http()
      .post("/api/v1/carriers")
      .set("Cookie", harness.brokerCookie)
      .send({ name })
      .expect(201);

    return z.object({ id: z.uuid() }).parse(response.body).id;
  }

  function sendToRosterDriver(deliveryId: string, rosterDriverId: string) {
    return http()
      .post(`/api/v1/deliveries/${deliveryId}/requests`)
      .set("Cookie", harness.brokerCookie)
      .send({ rosterDriverId });
  }

  type DeliveryPatch = {
    carrierId?: string | null;
    rosterDriverId?: string | null;
    truckNumber?: string | null;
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

  async function availability(rosterDriverId: string) {
    const response = await http()
      .get(`/api/v1/roster-drivers/${rosterDriverId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    return availabilitySchema.parse(response.body).availability;
  }

  it("puts a roster driver on a load outright, with their equipment, without waiting for them to accept", async () => {
    const rosterDriverId = await createRosterDriver(
      "Maya Patel",
      "Maya@Fleet.test",
      { truckNumber: "T-112", trailerNumber: "53-4410" }
    );

    const delivery = await harness.createDelivery("OWN-1");

    await sendToRosterDriver(delivery.id, rosterDriverId)
      .expect(201)
      .expect(({ body }) =>
        expect(body.request).toMatchObject({
          email: "maya@fleet.test",
          state: "accepted",
        })
      );

    // The office's own driver has the load: it is under way, not waiting.
    await expect(detail(delivery.id)).resolves.toMatchObject({
      status: "active",
      rosterDriver: { id: rosterDriverId, name: "Maya Patel" },
      truckNumber: "T-112",
      trailerNumber: "53-4410",
      currentRequest: { assigned: true, state: "accepted" },
    });

    await expect(availability(rosterDriverId)).resolves.toEqual({
      status: "on_load",
      delivery: expect.objectContaining({ id: delivery.id }),
      lastLocationAt: null,
    });

    // The driver finds it among their loads once they sign in.
    const driverCookie = await harness.verifiedDriver("maya@fleet.test");

    const mine = await http()
      .get("/api/v1/driver/deliveries")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(mine.body.data).toEqual([
      expect.objectContaining({ deliveryId: delivery.id, state: "accepted" }),
    ]);

    // Their loads are a list filter, and their name finds the load.
    const byDriver = await http()
      .get(`/api/v1/deliveries?rosterDriverId=${rosterDriverId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    const bySearch = await http()
      .get("/api/v1/deliveries?search=maya%20pat")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    for (const list of [byDriver, bySearch]) {
      expect(list.body.data).toEqual([
        expect.objectContaining({
          id: delivery.id,
          rosterDriver: expect.objectContaining({ id: rosterDriverId }),
        }),
      ]);
    }

    // The Drivers page's map: loads the organization's own drivers run,
    // without the ones a carrier runs or nobody has yet.
    await harness.createDelivery("OWN-2");

    const loadNumbers = async (path: string) => {
      const response = await http()
        .get(path)
        .set("Cookie", harness.brokerCookie)
        .expect(200);

      return z
        .object({ data: z.array(z.object({ loadNumber: z.string() })) })
        .parse(response.body)
        .data.map((item) => item.loadNumber)
        .toSorted();
    };

    await expect(loadNumbers("/api/v1/deliveries")).resolves.toStrictEqual([
      "OWN-1",
      "OWN-2",
    ]);

    await expect(
      loadNumbers("/api/v1/deliveries?ownDriversOnly=true")
    ).resolves.toStrictEqual(["OWN-1"]);
  });

  it("reassigns a load to another roster driver by assigning them", async () => {
    const first = await createRosterDriver("First", "first@fleet.test");

    const second = await createRosterDriver("Second", "second@fleet.test", {
      truckNumber: "T-200",
    });

    const delivery = await harness.createDelivery("OWN-2");
    await sendToRosterDriver(delivery.id, first).expect(201);

    // An edit cannot move a load its driver already has; assigning can.
    await patchDelivery(delivery.id, { rosterDriverId: second }).expect(409);
    await sendToRosterDriver(delivery.id, second).expect(201);

    await expect(detail(delivery.id)).resolves.toMatchObject({
      rosterDriver: { id: second },
      truckNumber: "T-200",
      trailerNumber: null,
      currentRequest: { email: "second@fleet.test", state: "accepted" },
    });

    await expect(availability(first)).resolves.toMatchObject({
      status: "free",
    });

    await expect(availability(second)).resolves.toMatchObject({
      status: "on_load",
    });
  });

  it("keeps a load either brokered or run by a roster driver", async () => {
    const rosterDriverId = await createRosterDriver("Own", "own@fleet.test");
    const carrierId = await createCarrier("Brokered Freight");

    const brokered = await harness.createDelivery("MIX-1");
    await patchDelivery(brokered.id, { carrierId }).expect(200);

    await sendToRosterDriver(brokered.id, rosterDriverId).expect(409);
    await patchDelivery(brokered.id, { rosterDriverId }).expect(409);

    // Switching sides in one edit is allowed.
    await patchDelivery(brokered.id, {
      carrierId: null,
      rosterDriverId,
    }).expect(200);

    const { customer } = await detail(brokered.id);

    await http()
      .post("/api/v1/deliveries")
      .set("Cookie", harness.brokerCookie)
      .send({
        customerId: customer.id,
        loadNumber: "MIX-2",
        carrierId,
        rosterDriverId,
      })
      .expect(400);

    // A typed email cannot go around the load's own driver.
    await http()
      .post(`/api/v1/deliveries/${brokered.id}/requests`)
      .set("Cookie", harness.brokerCookie)
      .send({ email: "someone@else.test" })
      .expect(409);

    await http()
      .post(`/api/v1/deliveries/${brokered.id}/requests`)
      .set("Cookie", harness.brokerCookie)
      .send({ email: "own@fleet.test", rosterDriverId })
      .expect(400);
  });

  it("refuses archived and unknown roster drivers for new assignments", async () => {
    const rosterDriverId = await createRosterDriver(
      "Retired",
      "retired@fleet.test"
    );

    const delivery = await harness.createDelivery("ARCH-1");
    await patchDelivery(delivery.id, { rosterDriverId }).expect(200);

    await http()
      .post(`/api/v1/roster-drivers/${rosterDriverId}/archive`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    // The planned load keeps them; a new load cannot have them.
    await expect(detail(delivery.id)).resolves.toMatchObject({
      rosterDriver: { id: rosterDriverId },
    });

    const other = await harness.createDelivery("ARCH-2");
    await patchDelivery(other.id, { rosterDriverId }).expect(409);
    await sendToRosterDriver(other.id, rosterDriverId).expect(409);

    await sendToRosterDriver(
      other.id,
      "00000000-0000-4000-8000-000000000000"
    ).expect(404);
  });

  it("brings a planned driver's equipment, keeps numbers the edit sends, and clears them for a carrier", async () => {
    const rosterDriverId = await createRosterDriver(
      "Planned",
      "planned@fleet.test",
      {
        truckNumber: "T-300",
        trailerNumber: "53-3000",
      }
    );

    const carrierId = await createCarrier("Later Carrier");
    const delivery = await harness.createDelivery("EQ-1");

    await patchDelivery(delivery.id, { rosterDriverId }).expect(200);

    await expect(detail(delivery.id)).resolves.toMatchObject({
      truckNumber: "T-300",
      trailerNumber: "53-3000",
    });

    await patchDelivery(delivery.id, { rosterDriverId: null }).expect(200);

    await patchDelivery(delivery.id, {
      rosterDriverId,
      truckNumber: "SPARE-1",
    }).expect(200);

    await expect(detail(delivery.id)).resolves.toMatchObject({
      truckNumber: "SPARE-1",
      trailerNumber: "53-3000",
    });

    await patchDelivery(delivery.id, {
      rosterDriverId: null,
      carrierId,
    }).expect(200);

    await expect(detail(delivery.id)).resolves.toMatchObject({
      rosterDriver: null,
      truckNumber: null,
      trailerNumber: null,
    });
  });

  it("puts a roster driver typed by email on the load and locks them in", async () => {
    const rosterDriverId = await createRosterDriver(
      "Typed",
      "typed@fleet.test",
      {
        truckNumber: "T-400",
      }
    );

    const other = await createRosterDriver("Other", "other@fleet.test");
    const delivery = await harness.createDelivery("TYPED-1");

    await harness.send(delivery.id, "Typed@Fleet.test");

    await expect(detail(delivery.id)).resolves.toMatchObject({
      status: "active",
      rosterDriver: { id: rosterDriverId },
      truckNumber: "T-400",
      currentRequest: { state: "accepted" },
    });

    await patchDelivery(delivery.id, { rosterDriverId: other }).expect(409);
    await patchDelivery(delivery.id, { rosterDriverId: null }).expect(409);
  });
});
