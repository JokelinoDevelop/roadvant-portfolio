import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { customerLocations } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createAdminOrganization } from "../../helpers/admin-organization";
import { createE2eApp } from "../../helpers/app-harness";
import { createE2eCustomer } from "../../helpers/customer";
import { resetE2eState } from "../../helpers/reset-state";

const MAIN_DC = {
  name: "Main DC",
  street: "1 Dock Rd",
  city: "Atlanta",
  region: "GA",
  postalCode: "30301",
  country: "US",
  timeZone: "America/New_York",
  defaultInstructions: "Check in at gate 2",
};

/** What the web stop form sends after the location is picked. */
function stopFrom(
  location: typeof MAIN_DC & { id: string },
  type: "pickup" | "dropoff"
) {
  return {
    type,
    customerLocationId: location.id,
    locationName: location.name,
    street: location.street,
    city: location.city,
    region: location.region,
    postalCode: location.postalCode,
    country: location.country,
    timeZone: location.timeZone,
    instructions: location.defaultInstructions,
  };
}

describe("stops planned from customer locations (e2e)", () => {
  let app: INestApplication;
  let cookie: string;
  let customerId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);

    ({ ownerCookie: cookie } = await createAdminOrganization(
      app,
      "stop-locations"
    ));

    const customer = await createE2eCustomer(app, cookie);
    customerId = customer.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** A location of `forCustomer`, geocoded as the worker would. */
  async function createLocation(forCustomer = customerId, body = MAIN_DC) {
    const { body: location } = await http()
      .post(`/api/v1/customers/${forCustomer}/locations`)
      .set("Cookie", cookie)
      .send(body)
      .expect(201);

    await db
      .update(customerLocations)
      .set({ latitude: 33.75, longitude: -84.39, geocodeStatus: "resolved" })
      .where(eq(customerLocations.id, location.id));

    return { ...body, id: z.string().parse(location.id) };
  }

  function createDelivery(stops: object[], forCustomer = customerId) {
    return http().post("/api/v1/deliveries").set("Cookie", cookie).send({
      customerId: forCustomer,
      loadNumber: crypto.randomUUID(),
      stops,
    });
  }

  /** The delivery's current stops as the broker reads them. */
  async function readStops(id: string) {
    const response = await http()
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", cookie)
      .expect(200);

    return z
      .array(z.record(z.string(), z.unknown()))
      .parse(response.body.stops);
  }

  it("copies a picked location into the stop, which later location edits leave alone", async () => {
    const location = await createLocation();

    const { body: created } = await createDelivery([
      stopFrom(location, "pickup"),
    ]).expect(201);

    const [stop] = await readStops(created.id);

    if (!stop) {
      throw new Error("The planned stop is missing");
    }

    const planned = {
      customerLocationId: location.id,
      locationName: "Main DC",
      street: "1 Dock Rd",
      timeZone: "America/New_York",
      instructions: "Check in at gate 2",
      // The location's resolved coordinates, without waiting for a lookup.
      coordinates: { latitude: 33.75, longitude: -84.39 },
    };

    expect(stop).toMatchObject(planned);

    await http()
      .patch(`/api/v1/customers/${customerId}/locations/${location.id}`)
      .set("Cookie", cookie)
      .send({
        name: "Renamed DC",
        street: "500 New Rd",
        defaultInstructions: "Dock 9",
      })
      .expect(200);

    await http()
      .post(`/api/v1/customers/${customerId}/locations/${location.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    const [afterLocationEdit] = await readStops(created.id);

    expect(afterLocationEdit).toMatchObject(planned);

    // Editing the stop's own fields keeps its reference to the archived location.
    await http()
      .patch(`/api/v1/deliveries/${created.id}/stops/${stop.id}`)
      .set("Cookie", cookie)
      .send({ instructions: "Call ahead" })
      .expect(200);

    const [afterStopEdit] = await readStops(created.id);

    expect(afterStopEdit).toMatchObject({
      customerLocationId: location.id,
      instructions: "Call ahead",
      street: "1 Dock Rd",
    });
  });

  it("refuses an archived location for a new stop", async () => {
    const location = await createLocation();

    await http()
      .post(`/api/v1/customers/${customerId}/locations/${location.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    await createDelivery([stopFrom(location, "pickup")]).expect(409);

    const { body: created } = await createDelivery([]).expect(201);

    await http()
      .post(`/api/v1/deliveries/${created.id}/stops`)
      .set("Cookie", cookie)
      .send(stopFrom(location, "dropoff"))
      .expect(409);
  });

  it("refuses another customer's or organization's location as missing", async () => {
    const sibling = await createE2eCustomer(app, cookie, "Sibling");
    const siblingLocation = await createLocation(sibling.id);

    await createDelivery([stopFrom(siblingLocation, "pickup")]).expect(404);

    const { body: created } = await createDelivery([]).expect(201);

    await http()
      .put(`/api/v1/deliveries/${created.id}/stops`)
      .set("Cookie", cookie)
      .send({ stops: [stopFrom(siblingLocation, "pickup")] })
      .expect(404);

    const other = await createAdminOrganization(app, "other-stop-locations");

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", other.ownerCookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    const otherCustomer = await createE2eCustomer(
      app,
      other.ownerCookie,
      "Foreign"
    );

    const { body: foreignLocation } = await http()
      .post(`/api/v1/customers/${otherCustomer.id}/locations`)
      .set("Cookie", other.ownerCookie)
      .send(MAIN_DC)
      .expect(201);

    await createDelivery([
      {
        ...stopFrom({ ...MAIN_DC, id: foreignLocation.id }, "pickup"),
      },
    ]).expect(404);
  });

  it("detaches stops from the previous customer's locations when the customer changes", async () => {
    const location = await createLocation();

    const { body: created } = await createDelivery([
      stopFrom(location, "pickup"),
    ]).expect(201);

    const newCustomer = await createE2eCustomer(app, cookie, "New customer");

    await http()
      .patch(`/api/v1/deliveries/${created.id}`)
      .set("Cookie", cookie)
      .send({ customerId: newCustomer.id })
      .expect(200);

    const [afterCustomerChange] = await readStops(created.id);

    expect(afterCustomerChange).toMatchObject({
      customerLocationId: null,
      street: "1 Dock Rd",
    });
  });

  it("keeps a retained stop's reference when a plan replacement omits it, and detaches on null", async () => {
    const location = await createLocation();

    const { body: created } = await createDelivery([
      stopFrom(location, "pickup"),
    ]).expect(201);

    const [stop] = await readStops(created.id);

    if (!stop) {
      throw new Error("The planned stop is missing");
    }

    const { customerLocationId: _omitted, ...withoutReference } = stopFrom(
      location,
      "pickup"
    );

    await http()
      .put(`/api/v1/deliveries/${created.id}/stops`)
      .set("Cookie", cookie)
      .send({ stops: [{ ...withoutReference, id: stop.id }] })
      .expect(200);

    const [afterOmitted] = await readStops(created.id);

    expect(afterOmitted).toMatchObject({ customerLocationId: location.id });

    await http()
      .put(`/api/v1/deliveries/${created.id}/stops`)
      .set("Cookie", cookie)
      .send({
        stops: [{ ...withoutReference, id: stop.id, customerLocationId: null }],
      })
      .expect(200);

    const [afterDetached] = await readStops(created.id);

    expect(afterDetached).toMatchObject({ customerLocationId: null });
  });
});
