import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { driverRequests, users } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

const PHONE = "+14155550199";
const IMAGE = "https://images.test/driver.jpg";

describe("driver contact on delivery detail (e2e)", () => {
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

  async function setPhone(email: string, phoneNumberVerified: boolean) {
    await db
      .update(users)
      .set({ image: IMAGE, phoneNumber: PHONE, phoneNumberVerified })
      .where(eq(users.email, email));
  }

  async function requestFor(loadNumber: string, email: string) {
    const { id } = await h.createDelivery(loadNumber);
    await h.send(id, email);
    const driverCookie = await h.verifiedDriver(email);

    const [stored] = await db
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, id));

    return {
      deliveryId: id,
      driverCookie,
      requestId: z.string().parse(stored?.id),
    };
  }

  async function accept(requestId: string, driverCookie: string) {
    await http()
      .post(`/api/v1/driver/requests/${requestId}/accept`)
      .set("Cookie", driverCookie)
      .expect(200);
  }

  async function detailContact(deliveryId: string) {
    const response = await http()
      .get(`/api/v1/deliveries/${deliveryId}`)
      .set("Cookie", h.brokerCookie)
      .expect(200);

    return {
      name: response.body.currentRequest?.driverName,
      image: response.body.currentRequest?.driverImage,
      phone: response.body.currentRequest?.driverPhone,
    };
  }

  it("shows the accepting driver's name, picture and verified phone", async () => {
    const email = "verified-phone@roadvant.test";

    const { deliveryId, driverCookie, requestId } = await requestFor(
      "LOAD-PHONE",
      email
    );

    await setPhone(email, true);
    await accept(requestId, driverCookie);

    const contact = await detailContact(deliveryId);

    expect(contact.phone).toBe(PHONE);
    expect(contact.image).toBe(IMAGE);
    expect(contact.name).toStrictEqual(expect.any(String));
  });

  it("hides an unverified number", async () => {
    const email = "unverified-phone@roadvant.test";

    const { deliveryId, driverCookie, requestId } = await requestFor(
      "LOAD-UNVERIFIED",
      email
    );

    await setPhone(email, false);
    await accept(requestId, driverCookie);

    await expect(detailContact(deliveryId)).resolves.toMatchObject({
      phone: null,
    });
  });

  it("hides the driver's contact until the request is accepted", async () => {
    const email = "pending-phone@roadvant.test";
    const { deliveryId } = await requestFor("LOAD-PENDING-PHONE", email);
    await setPhone(email, true);

    await expect(detailContact(deliveryId)).resolves.toStrictEqual({
      name: null,
      image: null,
      phone: null,
    });
  });
});
