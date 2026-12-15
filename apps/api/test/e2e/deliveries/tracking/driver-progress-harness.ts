import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import { deliveryStops } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createTrackingHarness } from "./tracking-harness";

export async function createDriverProgressHarness(app?: INestApplication) {
  const h = await createTrackingHarness(app);

  const [stop] = await db
    .insert(deliveryStops)
    .values([
      {
        deliveryId: h.assignment.deliveryId,
        position: 0,
        type: "pickup",
        timeZone: "UTC",
      },
      {
        deliveryId: h.assignment.deliveryId,
        position: 1,
        type: "dropoff",
        timeZone: "UTC",
      },
    ])
    .returning();

  if (!stop) {
    throw new Error("Missing stop fixture");
  }

  const command = (
    path: string,
    commandId = randomUUID(),
    cookie = h.owner.cookie
  ) =>
    request(h.app.getHttpServer())
      .post(`/api/v1/driver/deliveries/${h.assignment.requestId}/${path}`)
      .set("Cookie", cookie)
      .send({ commandId });

  const detail = () =>
    request(h.app.getHttpServer())
      .get(`/api/v1/driver/deliveries/${h.assignment.requestId}`)
      .set("Cookie", h.owner.cookie);

  return { ...h, stopId: stop.id, command, detail };
}
