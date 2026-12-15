import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import type { GeofenceOutline } from "@roadvant/shared/geofence";

import { deliveries, deliveryStops } from "@/core/database/schemas";
import { CustomerLocationsRepository } from "@/customers/locations/customer-locations.repository";
import { StopPlansRepository } from "@/deliveries/stops/stop-plans.repository";
import { placeColumnsWithArrivalArea } from "@/geofences/arrival-area.sql";
import { GeofenceShapesRepository } from "@/geofences/geofence-shapes.repository";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";
import {
  OutlineCrossesItselfException,
  OutlineFarFromPlaceException,
  OutlineTooLargeException,
} from "@/geofences/geofences.exceptions";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { offset } from "./geofencing.fixtures";
import type { Place } from "./geofencing.fixtures";

const DEPOT: Place = { latitude: 33.749, longitude: -84.388 };

function round(degrees: number) {
  return Math.round(degrees * 1e6) / 1e6;
}

/** A closed ring through `corners` given as [east, north] meters from `origin`. */
function outline(origin: Place, corners: [number, number][]): GeofenceOutline {
  const ring = [...corners, corners[0] ?? [0, 0]].map(([east, north]) => {
    const corner = offset(origin, north, east);

    // Six decimals (about 0.1 m), as clients send them.
    return [round(corner.longitude), round(corner.latitude)];
  });

  return { type: "Polygon", coordinates: [ring] };
}

const yard = outline(DEPOT, [
  [-100, -100],
  [100, -100],
  [100, 100],
  [-100, 100],
]);

describe("arrival areas (integration)", () => {
  let moduleRef: TestingModule;
  let shapes: GeofenceShapesService;
  let locations: CustomerLocationsRepository;
  let stopPlans: StopPlansRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      GeofenceShapesService,
      GeofenceShapesRepository,
      CustomerLocationsRepository,
      StopPlansRepository,
    ]);

    shapes = moduleRef.get(GeofenceShapesService);
    locations = moduleRef.get(CustomerLocationsRepository);
    stopPlans = moduleRef.get(StopPlansRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("accepts a facility-sized outline around the place", async () => {
    await expect(
      shapes.assertSavable({ kind: "outline", outline: yard }, DEPOT)
    ).resolves.toBeUndefined();
  });

  it("rejects an outline that crosses itself", async () => {
    const bowtie = outline(DEPOT, [
      [-100, -100],
      [100, 100],
      [100, -100],
      [-100, 100],
    ]);

    await expect(
      shapes.assertSavable({ kind: "outline", outline: bowtie }, DEPOT)
    ).rejects.toBeInstanceOf(OutlineCrossesItselfException);
  });

  it("rejects an outline larger than a facility", async () => {
    const county = outline(DEPOT, [
      [-3000, -3000],
      [3000, -3000],
      [3000, 3000],
      [-3000, 3000],
    ]);

    await expect(
      shapes.assertSavable({ kind: "outline", outline: county }, DEPOT)
    ).rejects.toBeInstanceOf(OutlineTooLargeException);
  });

  it("rejects an outline far from the place, but not one for a place not yet geocoded", async () => {
    const elsewhere = { kind: "outline", outline: yard } as const;
    const farPlace = offset(DEPOT, 5000);

    await expect(
      shapes.assertSavable(elsewhere, farPlace)
    ).rejects.toBeInstanceOf(OutlineFarFromPlaceException);

    await expect(
      shapes.assertSavable(elsewhere, null)
    ).resolves.toBeUndefined();
  });

  it("copies a picked location's arrival area to the stop, which then keeps its own", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const scope = {
      organizationId: owner.organizationId,
      customerId: owner.customerId,
    };

    const location = await locations.create(
      scope,
      {
        name: "Atlanta DC",
        street: "1 Dock Rd",
        city: "Atlanta",
        country: "US",
        timeZone: "America/New_York",
        arrivalArea: { kind: "outline", outline: yard },
      },
      { ...DEPOT, geocodeStatus: "resolved" }
    );

    expect(location.arrivalArea).toEqual({ kind: "outline", outline: yard });

    const [delivery] = await db
      .insert(deliveries)
      .values({
        organizationId: owner.organizationId,
        customerId: owner.customerId,
        createdBy: owner.userId,
        loadNumber: randomUUID(),
      })
      .returning({ id: deliveries.id });

    const deliveryId = delivery?.id ?? "";

    const locked = await locations.findManyForShare(scope, [location.id]);

    const lockedLocations = new Map(locked.map((row) => [row.id, row]));

    await stopPlans.replace(
      deliveryId,
      [],
      [
        {
          type: "pickup",
          locationName: "Atlanta DC",
          street: "1 Dock Rd",
          city: "Atlanta",
          country: "US",
          timeZone: "America/New_York",
          customerLocationId: location.id,
        },
      ],
      lockedLocations
    );

    await locations.update(scope, location.id, {
      arrivalArea: { kind: "circle", radiusMeters: 400 },
    });

    const [stop] = await db
      .select(placeColumnsWithArrivalArea(deliveryStops))
      .from(deliveryStops);

    expect(stop?.arrivalArea).toEqual({ kind: "outline", outline: yard });
  });
});
