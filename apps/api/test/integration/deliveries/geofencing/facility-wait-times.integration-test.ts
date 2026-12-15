import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  customerLocationDwell,
  customerLocations,
  deliveries,
  deliveryStops,
} from "@/core/database/schemas";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  createGeofenceScenario,
  GEOFENCE_ENGINE_PROVIDERS,
  insertPoints,
  offset,
  visitTrack,
} from "./geofencing.fixtures";
import type { Place } from "./geofencing.fixtures";

const DC: Place = { latitude: 41.9981, longitude: 21.4254 };

/** A saved facility at `DC` of the delivery's customer, picked by its first stop. */
async function facilityOn(deliveryId: string, stopId: string) {
  const [delivery] = await db
    .select({
      organizationId: deliveries.organizationId,
      customerId: deliveries.customerId,
    })
    .from(deliveries)
    .where(eq(deliveries.id, deliveryId));

  const [location] = await db
    .insert(customerLocations)
    .values({
      organizationId: delivery?.organizationId ?? "",
      customerId: delivery?.customerId ?? "",
      name: "Skopje DC",
      street: "1 Dock Rd",
      city: "Skopje",
      country: "MK",
      timeZone: "Europe/Skopje",
      ...DC,
      geocodeStatus: "resolved",
    })
    .returning({ id: customerLocations.id });

  await db
    .update(deliveryStops)
    .set({ customerLocationId: location?.id ?? null })
    .where(eq(deliveryStops.id, stopId));

  return location?.id ?? "";
}

function dwellOf(locationId: string) {
  return db
    .select({
      stopType: customerLocationDwell.stopType,
      visitCount: customerLocationDwell.visitCount,
      typicalDwellMinutes: customerLocationDwell.typicalDwellMinutes,
    })
    .from(customerLocationDwell)
    .where(eq(customerLocationDwell.customerLocationId, locationId));
}

describe("facility wait times (integration)", () => {
  let moduleRef: TestingModule;
  let engine: StopVisitsService;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule(GEOFENCE_ENGINE_PROVIDERS);
    engine = moduleRef.get(StopVisitsService);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("updates the facility's figures when a visit there closes, per stop type", async () => {
    const { session, stopIds } = await createGeofenceScenario([DC]);
    const locationId = await facilityOn(session.deliveryId, stopIds[0] ?? "");

    await insertPoints(
      session.id,
      visitTrack(DC, { startMinute: 1, firstSequence: 0, stayMinutes: 20 })
    );

    await engine.evaluateNextPage(session.id);

    expect(await dwellOf(locationId)).toStrictEqual([
      { stopType: "pickup", visitCount: 1, typicalDwellMinutes: 20 },
    ]);
  });

  it("ignores a truck driving past and leaves other organizations' facilities alone", async () => {
    const own = await createGeofenceScenario([DC]);

    const ownLocation = await facilityOn(
      own.session.deliveryId,
      own.stopIds[0] ?? ""
    );

    const other = await createGeofenceScenario([DC]);

    const otherLocation = await facilityOn(
      other.session.deliveryId,
      other.stopIds[0] ?? ""
    );

    // Two minutes inside: a drive-by, never a visit.
    await insertPoints(own.session.id, [
      { ...offset(DC, 2000), sequence: 0, minute: 1 },
      { ...DC, sequence: 1, minute: 2 },
      { ...DC, sequence: 2, minute: 3 },
      { ...offset(DC, -2000), sequence: 3, minute: 4 },
      { ...offset(DC, -4000), sequence: 4, minute: 5 },
    ]);

    await insertPoints(
      other.session.id,
      visitTrack(DC, { startMinute: 1, firstSequence: 0, stayMinutes: 45 })
    );

    await engine.evaluateNextPage(own.session.id);
    await engine.evaluateNextPage(other.session.id);

    expect(await dwellOf(ownLocation)).toStrictEqual([]);

    expect(await dwellOf(otherLocation)).toStrictEqual([
      { stopType: "pickup", visitCount: 1, typicalDwellMinutes: 45 },
    ]);
  });
});
