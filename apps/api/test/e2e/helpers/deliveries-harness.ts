import type { TestingModuleBuilder } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createE2eApp } from "./app-harness";
import {
  signInAsInitialAdmin,
  signInAsRegularUser,
  signUpAsRegularUser,
} from "./auth-helper";
import { createE2eCustomer } from "./customer";
import { resetE2eState } from "./reset-state";

type DeliveryStopInput = {
  city?: string;
  country?: string;
  locationName: string;
  street?: string;
  timeZone: string;
  type: "pickup" | "dropoff";
};

const stops: DeliveryStopInput[] = [
  {
    type: "pickup",
    locationName: "Origin",
    street: "1 Main",
    city: "Skopje",
    country: "MK",
    timeZone: "Europe/Skopje",
  },
  {
    type: "dropoff",
    locationName: "Destination",
    street: "2 Main",
    city: "Ohrid",
    country: "MK",
    timeZone: "Europe/Skopje",
  },
];

export async function createDeliveriesHarness(
  configure?: (builder: TestingModuleBuilder) => void
) {
  const app = await createE2eApp(configure);

  let brokerCookie = "";
  let customerId = "";
  let organizationId = "";

  async function reset() {
    await resetE2eState(app);
    const adminCookie = await signInAsInitialAdmin(app);
    const [admin] = await db.select({ id: users.id }).from(users);

    if (!admin) {
      throw new Error("E2E admin missing");
    }

    const organization = await request(app.getHttpServer())
      .post("/api/v1/organizations")
      .set("Cookie", adminCookie)
      .send({
        name: "Deliveries Test",
        slug: "deliveries-test",
        userId: admin.id,
      })
      .expect(201);

    organizationId = z.string().parse(organization.body.id);

    brokerCookie = await signInAsInitialAdmin(app);
    const customer = await createE2eCustomer(app, brokerCookie);
    customerId = customer.id;
  }

  async function createDelivery(
    loadNumber: string,
    deliveryStops: DeliveryStopInput[] = stops
  ) {
    const response = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber, stops: deliveryStops })
      .expect(201);

    return z.object({ id: z.string() }).parse(response.body);
  }

  async function verifiedDriver(email: string) {
    await signUpAsRegularUser(app, email);

    await db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.email, email));

    return signInAsRegularUser(app, email);
  }

  function send(deliveryId: string, email: string) {
    return request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/requests`)
      .set("Cookie", brokerCookie)
      .send({ email })
      .expect(201);
  }

  return {
    app,
    get brokerCookie() {
      return brokerCookie;
    },
    get organizationId() {
      return organizationId;
    },
    createDelivery,
    reset,
    send,
    verifiedDriver,
  };
}
