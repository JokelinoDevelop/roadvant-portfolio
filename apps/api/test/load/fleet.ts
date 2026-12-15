import { randomUUID } from "node:crypto";

import {
  deliveries,
  deliveryStops,
  deliveryTrackingSessions,
  driverRequests,
  organizationZones,
  users,
} from "@/core/database/schemas";

import { db } from "../helpers/test-database";
import { createIntegrationDeliveryOrganization } from "../integration/helpers/database-harness";

/** Trucks per organization, and company zones each organization watches. */
const TRUCKS_PER_ORGANIZATION = 250;
const ZONES_PER_ORGANIZATION = 20;
const INSERT_CHUNK = 1000;

export type Truck = {
  sessionId: string;
  driverId: string;
  installationId: string;
  /** Where the first stop is; the truck drives north through it. */
  stop: { latitude: number; longitude: number };
};

function chunks<T>(rows: T[]) {
  return Array.from({ length: Math.ceil(rows.length / INSERT_CHUNK) }, (_, i) =>
    rows.slice(i * INSERT_CHUNK, (i + 1) * INSERT_CHUNK)
  );
}

/** Spread over the contiguous United States, deterministic per index. */
function stopFor(index: number) {
  return {
    latitude: 31 + ((index * 7919) % 1300) / 100,
    longitude: -118 + ((index * 104_729) % 3800) / 100,
  };
}

/**
 * `count` active deliveries with two stops each, accepted and started by a
 * driver of their own, each with an open tracking session that started at
 * `startedAt`. Bulk inserts; a few organizations own them all.
 */
export async function createFleet(count: number, startedAt: Date) {
  const organizationCount = Math.ceil(count / TRUCKS_PER_ORGANIZATION);

  const owners: Awaited<
    ReturnType<typeof createIntegrationDeliveryOrganization>
  >[] = [];

  for (let index = 0; index < organizationCount; index += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- A handful of organizations, created in order.
    owners.push(await createIntegrationDeliveryOrganization());
  }

  const trucks: Truck[] = [];
  const userRows: (typeof users.$inferInsert)[] = [];
  const deliveryRows: (typeof deliveries.$inferInsert)[] = [];
  const stopRows: (typeof deliveryStops.$inferInsert)[] = [];
  const requestRows: (typeof driverRequests.$inferInsert)[] = [];
  const sessionRows: (typeof deliveryTrackingSessions.$inferInsert)[] = [];

  for (let index = 0; index < count; index += 1) {
    const owner = owners[index % organizationCount];

    if (!owner) {
      throw new Error("Missing organization");
    }

    const driverId = randomUUID();
    const deliveryId = randomUUID();
    const requestId = randomUUID();
    const sessionId = randomUUID();
    const installationId = randomUUID();
    const stop = stopFor(index);

    userRows.push({
      id: driverId,
      name: `Load driver ${index}`,
      email: `${driverId}@load.roadvant.test`,
    });

    deliveryRows.push({
      id: deliveryId,
      organizationId: owner.organizationId,
      customerId: owner.customerId,
      createdBy: owner.userId,
      loadNumber: `LOAD-${index}-${deliveryId.slice(0, 8)}`,
      status: "active",
    });

    stopRows.push(
      {
        deliveryId,
        position: 0,
        type: "pickup",
        locationName: `Pickup ${index}`,
        timeZone: "UTC",
        ...stop,
        geocodeStatus: "resolved",
      },
      {
        deliveryId,
        position: 1,
        type: "dropoff",
        locationName: `Drop-off ${index}`,
        timeZone: "UTC",
        latitude: stop.latitude + 1,
        longitude: stop.longitude,
        geocodeStatus: "resolved",
      }
    );

    requestRows.push({
      id: requestId,
      deliveryId,
      email: `${driverId}@load.roadvant.test`,
      senderId: owner.userId,
      matchedUserId: driverId,
      acceptedBy: driverId,
      acceptedAt: startedAt,
      startedAt,
      state: "accepted",
    });

    sessionRows.push({
      id: sessionId,
      organizationId: owner.organizationId,
      deliveryId,
      requestId,
      driverId,
      installationId,
      serverStartedAt: startedAt,
      clientStartedAt: startedAt,
    });

    trucks.push({ sessionId, driverId, installationId, stop });
  }

  const zoneRows = owners.flatMap((owner, organizationIndex) =>
    Array.from({ length: ZONES_PER_ORGANIZATION }, (_, zoneIndex) => {
      // Some zones sit on the trucks' routes, the rest elsewhere.
      const center = stopFor(organizationIndex * 997 + zoneIndex * 31);

      return {
        organizationId: owner.organizationId,
        name: `Load zone ${zoneIndex}`,
        kind: zoneIndex % 5 === 0 ? ("restricted" as const) : ("yard" as const),
        latitude: center.latitude - 0.05,
        longitude: center.longitude,
        arrivalRadiusMeters: 800,
        createdBy: owner.userId,
      };
    })
  );

  for (const rows of chunks(userRows)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Bulk inserts in order (foreign keys).
    await db.insert(users).values(rows);
  }

  for (const rows of chunks(deliveryRows)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Bulk inserts in order (foreign keys).
    await db.insert(deliveries).values(rows);
  }

  for (const rows of chunks(stopRows)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Bulk inserts in order (foreign keys).
    await db.insert(deliveryStops).values(rows);
  }

  for (const rows of chunks(requestRows)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Bulk inserts in order (foreign keys).
    await db.insert(driverRequests).values(rows);
  }

  for (const rows of chunks(sessionRows)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Bulk inserts in order (foreign keys).
    await db.insert(deliveryTrackingSessions).values(rows);
  }

  await db.insert(organizationZones).values(zoneRows);

  return trucks;
}

const KM_IN_DEGREES = 1 / 111.32;

/**
 * Where `truck` is `minute` minutes into the run: 3 km south of its first
 * stop at 60 km/h, a 6-minute stop, then on north, so a 10-minute run opens,
 * confirms and closes a visit per truck.
 */
export function positionAt(truck: Truck, minute: number) {
  let kmAlong = 0;

  if (minute < 3) {
    kmAlong = minute - 3;
  } else if (minute >= 9) {
    kmAlong = minute - 9;
  }

  return {
    latitude: truck.stop.latitude + kmAlong * KM_IN_DEGREES,
    longitude: truck.stop.longitude,
  };
}
