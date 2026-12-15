import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";

import { GeocodingQueue } from "@/core/geocoding/geocoding.queue";

import { createE2eApp } from "../../helpers/app-harness";

describe("geocoding queue against Redis (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  afterAll(async () => {
    await app.close();
  });

  // BullMQ validates custom job ids when adding; a rejected id would leave
  // every stop and location pending until reconciliation fails the same way.
  it.each(["stop", "customer_location"] as const)(
    "accepts a %s lookup under its per-record job id",
    async (target) => {
      const queue = app.get(GeocodingQueue, { strict: false });

      await expect(
        queue.enqueue(target, randomUUID())
      ).resolves.toBeUndefined();
    }
  );
});
