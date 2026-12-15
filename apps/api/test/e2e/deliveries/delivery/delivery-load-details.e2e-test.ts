import request from "supertest";

import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

describe("delivery load details (e2e)", () => {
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

  function detail(id: string) {
    return http()
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", h.brokerCookie)
      .expect(200)
      .then((response) => response.body);
  }

  function patch(id: string, body: Record<string, number | string | null>) {
    return http()
      .patch(`/api/v1/deliveries/${id}`)
      .set("Cookie", h.brokerCookie)
      .send(body);
  }

  it("returns unset load details as null", async () => {
    const { id } = await h.createDelivery("LOAD-PLAIN");

    await expect(detail(id)).resolves.toMatchObject({
      equipmentType: null,
      palletCount: null,
      trailerLengthFt: null,
      weightLb: null,
    });
  });

  it("updates and clears load details", async () => {
    const { id } = await h.createDelivery("LOAD-EDIT");

    await patch(id, {
      equipmentType: "flatbed",
      palletCount: 18,
      trailerLengthFt: 48,
      weightLb: 41_000,
    }).expect(200);

    await expect(detail(id)).resolves.toMatchObject({
      equipmentType: "flatbed",
      palletCount: 18,
      trailerLengthFt: 48,
      weightLb: 41_000,
    });

    await patch(id, { equipmentType: null, weightLb: null }).expect(200);

    await expect(detail(id)).resolves.toMatchObject({
      equipmentType: null,
      palletCount: 18,
      trailerLengthFt: 48,
      weightLb: null,
    });
  });

  it("rejects unknown equipment and non-positive or fractional measures", async () => {
    const { id } = await h.createDelivery("LOAD-INVALID");

    const invalidBodies: Record<string, number | string>[] = [
      { equipmentType: "tanker" },
      { weightLb: 0 },
      { palletCount: -2 },
      { trailerLengthFt: 52.5 },
    ];

    await Promise.all(invalidBodies.map((body) => patch(id, body).expect(400)));

    await expect(detail(id)).resolves.toMatchObject({
      equipmentType: null,
      palletCount: null,
      trailerLengthFt: null,
      weightLb: null,
    });
  });

  it("reports a taken load number as an issue on that field", async () => {
    const { id } = await h.createDelivery("LOAD-TAKEN");
    await h.createDelivery("LOAD-OTHER");

    const response = await patch(id, { loadNumber: "LOAD-OTHER" }).expect(409);

    expect(response.body.issues).toStrictEqual([
      {
        message: "A delivery with this load number already exists",
        path: "loadNumber",
      },
    ]);
  });
});
