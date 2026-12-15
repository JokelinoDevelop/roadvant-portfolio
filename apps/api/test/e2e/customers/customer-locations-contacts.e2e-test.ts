// oxlint-disable eslint/no-await-in-loop -- HTTP assertions intentionally exercise each route sequentially.
import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import request from "supertest";
import { vi } from "vitest";

import type { Auth } from "@/auth/auth.config";

import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { createE2eCustomer } from "../helpers/customer";
import { resetE2eState } from "../helpers/reset-state";

const locationBody = {
  name: " Main DC ",
  street: "1 Dock Rd",
  city: "Atlanta",
  region: "GA",
  postalCode: "",
  country: "US",
  timeZone: "America/New_York",
  receivingHours: "Mon–Fri 06:00–14:00",
  dockNotes: "Doors 4–9",
  defaultInstructions: "Check in at gate 2",
};

const contactBody = {
  name: "Dana Receiver",
  email: " Dana@Acme.TEST ",
  phone: "555",
  role: "receiving",
};

const locationsPath = (customerId: string) =>
  `/api/v1/customers/${customerId}/locations`;

const contactsPath = (customerId: string) =>
  `/api/v1/customers/${customerId}/contacts`;

describe("customer locations, contacts and billing HTTP contract", () => {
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
      "customer-profiles"
    ));

    const customer = await createE2eCustomer(app, cookie);
    customerId = customer.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it("creates a location pending geocoding, edits it and archives it out of the default list", async () => {
    const { body: location } = await http()
      .post(locationsPath(customerId))
      .set("Cookie", cookie)
      .send(locationBody)
      .expect(201);

    expect(location).toMatchObject({
      customerId,
      name: "Main DC",
      postalCode: null,
      timeZone: "America/New_York",
      latitude: null,
      longitude: null,
      geocodeStatus: "pending",
      defaultInstructions: "Check in at gate 2",
      archivedAt: null,
    });

    expect(location).not.toHaveProperty("organizationId");

    const { body: edited } = await http()
      .patch(`${locationsPath(customerId)}/${location.id}`)
      .set("Cookie", cookie)
      .send({ dockNotes: null, receivingHours: "24/7" })
      .expect(200);

    expect(edited).toMatchObject({ dockNotes: null, receivingHours: "24/7" });

    await http()
      .post(`${locationsPath(customerId)}/${location.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    const current = await http()
      .get(locationsPath(customerId))
      .set("Cookie", cookie)
      .expect(200);

    expect(current.body.data).toEqual([]);

    const all = await http()
      .get(locationsPath(customerId))
      .query({ includeArchived: true })
      .set("Cookie", cookie)
      .expect(200);

    expect(all.body.data).toEqual([
      expect.objectContaining({
        id: location.id,
        archivedAt: expect.any(String),
      }),
    ]);

    await http()
      .post(`${locationsPath(customerId)}/${location.id}/unarchive`)
      .set("Cookie", cookie)
      .expect(200)
      .expect((response) => expect(response.body.archivedAt).toBeNull());
  });

  it("rejects incomplete addresses, unknown time zones and server-owned fields", async () => {
    for (const body of [
      { ...locationBody, street: "  " },
      { ...locationBody, timeZone: "Mars/Olympus" },
      { ...locationBody, latitude: 1 },
      { ...locationBody, geocodeStatus: "resolved" },
    ]) {
      await http()
        .post(locationsPath(customerId))
        .set("Cookie", cookie)
        .send(body)
        .expect(400);
    }
  });

  it("lowercases contact emails and keeps one entry per email, archived ones included", async () => {
    const { body: contact } = await http()
      .post(contactsPath(customerId))
      .set("Cookie", cookie)
      .send(contactBody)
      .expect(201);

    expect(contact).toMatchObject({
      customerId,
      email: "dana@acme.test",
      role: "receiving",
      notes: null,
    });

    await http()
      .post(`${contactsPath(customerId)}/${contact.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    await http()
      .post(contactsPath(customerId))
      .set("Cookie", cookie)
      .send({ ...contactBody, email: "dana@acme.test", role: "billing" })
      .expect(409);

    await http()
      .post(contactsPath(customerId))
      .set("Cookie", cookie)
      .send({ ...contactBody, role: "accounting" })
      .expect(400);

    const { body: billing } = await http()
      .post(contactsPath(customerId))
      .set("Cookie", cookie)
      .send({ name: "Bill", email: "ap@acme.test", role: "billing" })
      .expect(201);

    await http()
      .patch(`${contactsPath(customerId)}/${billing.id}`)
      .set("Cookie", cookie)
      .send({ email: "DANA@acme.test" })
      .expect(409);

    const listed = await http()
      .get(contactsPath(customerId))
      .query({ includeArchived: true })
      .set("Cookie", cookie)
      .expect(200);

    expect(listed.body.data.map((row: { name: string }) => row.name)).toEqual([
      "Bill",
      "Dana Receiver",
    ]);
  });

  it("saves billing terms and requires a credit limit's amount and currency together", async () => {
    const { body: saved } = await http()
      .patch(`/api/v1/customers/${customerId}`)
      .set("Cookie", cookie)
      .send({
        billingAddress: "Acme AP\n1 Ledger Way\nAtlanta, GA",
        paymentTermsDays: 30,
        creditLimitCents: 5_000_000,
        creditLimitCurrency: "cad",
      })
      .expect(200);

    expect(saved).toMatchObject({
      billingAddress: "Acme AP\n1 Ledger Way\nAtlanta, GA",
      paymentTermsDays: 30,
      creditLimitCents: 5_000_000,
      creditLimitCurrency: "CAD",
    });

    for (const body of [
      { creditLimitCents: 100 },
      { creditLimitCents: null, creditLimitCurrency: "USD" },
      { creditLimitCents: 100, creditLimitCurrency: "JPY" },
      { paymentTermsDays: 366 },
    ]) {
      await http()
        .patch(`/api/v1/customers/${customerId}`)
        .set("Cookie", cookie)
        .send(body)
        .expect(400);
    }

    const { body: cleared } = await http()
      .patch(`/api/v1/customers/${customerId}`)
      .set("Cookie", cookie)
      .send({
        creditLimitCents: null,
        creditLimitCurrency: null,
        paymentTermsDays: null,
      })
      .expect(200);

    expect(cleared).toMatchObject({
      creditLimitCents: null,
      creditLimitCurrency: null,
      paymentTermsDays: null,
      billingAddress: "Acme AP\n1 Ledger Way\nAtlanta, GA",
    });
  });

  it("treats another organization's customer, location and contact as missing", async () => {
    const { body: location } = await http()
      .post(locationsPath(customerId))
      .set("Cookie", cookie)
      .send(locationBody)
      .expect(201);

    const { body: contact } = await http()
      .post(contactsPath(customerId))
      .set("Cookie", cookie)
      .send(contactBody)
      .expect(201);

    // The same organization's other customer does not own them either.
    const sibling = await createE2eCustomer(app, cookie, "Sibling");

    await http()
      .patch(`${locationsPath(sibling.id)}/${location.id}`)
      .set("Cookie", cookie)
      .send({ name: "Moved" })
      .expect(404);

    await http()
      .post(`${contactsPath(sibling.id)}/${contact.id}/archive`)
      .set("Cookie", cookie)
      .expect(404);

    const other = await createAdminOrganization(app, "other-profiles");
    cookie = other.ownerCookie;

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", cookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    for (const id of [customerId, randomUUID()]) {
      await http().get(locationsPath(id)).set("Cookie", cookie).expect(404);

      await http()
        .post(locationsPath(id))
        .set("Cookie", cookie)
        .send(locationBody)
        .expect(404);

      await http()
        .patch(`${locationsPath(id)}/${location.id}`)
        .set("Cookie", cookie)
        .send({ name: "Hijacked" })
        .expect(404);

      await http()
        .post(`${locationsPath(id)}/${location.id}/archive`)
        .set("Cookie", cookie)
        .expect(404);

      await http().get(contactsPath(id)).set("Cookie", cookie).expect(404);

      await http()
        .post(contactsPath(id))
        .set("Cookie", cookie)
        .send(contactBody)
        .expect(404);

      await http()
        .patch(`${contactsPath(id)}/${contact.id}`)
        .set("Cookie", cookie)
        .send({ name: "Hijacked" })
        .expect(404);

      await http()
        .post(`${contactsPath(id)}/${contact.id}/unarchive`)
        .set("Cookie", cookie)
        .expect(404);
    }

    await http()
      .get(locationsPath("not-a-uuid"))
      .set("Cookie", cookie)
      .expect(400);
  });

  it("requires the delivery management permission like the rest of the customer directory", async () => {
    const authService = app.get<AuthService<Auth>>(AuthService);
    type PermissionResponse = Awaited<
      ReturnType<typeof authService.api.hasPermission>
    >;

    const permissionSpy = vi
      .spyOn(authService.api, "hasPermission")
      .mockResolvedValue(
        // SAFETY: Match the permission endpoint's null-error unsuccessful result.
        { error: null, success: false } as PermissionResponse
      );

    try {
      await http()
        .get(locationsPath(customerId))
        .set("Cookie", cookie)
        .expect(403);

      await http()
        .post(locationsPath(customerId))
        .set("Cookie", cookie)
        .send(locationBody)
        .expect(403);

      await http()
        .get(contactsPath(customerId))
        .set("Cookie", cookie)
        .expect(403);

      await http()
        .post(contactsPath(customerId))
        .set("Cookie", cookie)
        .send(contactBody)
        .expect(403);
    } finally {
      permissionSpy.mockRestore();
    }

    await http().get(locationsPath(customerId)).expect(401);
  });
});
