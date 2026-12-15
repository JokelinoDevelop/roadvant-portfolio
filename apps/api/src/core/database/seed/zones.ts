import type { PgInsertValue } from "drizzle-orm/pg-core";

import { geographyFromGeoJson } from "@/core/database/geography";
import type { StopVisit, ZoneVisitInsert } from "@/core/database/schemas";
import { organizationZones, zoneVisits } from "@/core/database/schemas";
import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import { facilityAt } from "./facilities";
import type { SeededGraph, SeedTx } from "./seeded-graph";
import { offsetByMinutes } from "./seeded-graph";
import type { SeededSessionTrail } from "./stop-visits";

/** A zone insert; outlines are SQL expressions. */
type ZoneInsert = PgInsertValue<typeof organizationZones>;

/** Degrees of latitude per meter, for laying out small fixture shapes. */
const DEGREES_PER_METER = 1 / 111_320;

/** A rectangle around a point, as a closed GeoJSON ring (fixture geometry). */
function rectangleAround(
  latitude: number,
  longitude: number,
  halfWidthMeters: number,
  halfHeightMeters: number
) {
  const dLat = halfHeightMeters * DEGREES_PER_METER;

  const dLng =
    (halfWidthMeters * DEGREES_PER_METER) /
    Math.cos((latitude * Math.PI) / 180);

  const corners = [
    [longitude - dLng, latitude - dLat],
    [longitude + dLng, latitude - dLat],
    [longitude + dLng, latitude + dLat],
    [longitude - dLng, latitude + dLat],
  ];

  return {
    type: "Polygon" as const,
    coordinates: [[...corners, corners[0] ?? [longitude, latitude]]],
  };
}

/**
 * Company places on the lanes the trucks drive, `fraction` of the way from
 * the lane's shipper to its receiver on the straight line. Busy-day trucks
 * on long legs take their break at their lane's rest stop, so the zone sits
 * exactly where their trail waits.
 */
export const ROUTE_ZONES = [
  {
    name: "I-65 Elizabethtown truck stop",
    kind: "rest_area",
    lane: { from: 0, to: 1 },
    fraction: 0.55,
    radiusMeters: 400,
  },
  {
    name: "US-83 Perryton truck stop",
    kind: "rest_area",
    lane: { from: 2, to: 3 },
    fraction: 0.5,
    radiusMeters: 400,
  },
  {
    name: "I-10 Blythe truck stop",
    kind: "rest_area",
    lane: { from: 4, to: 5 },
    fraction: 0.5,
    radiusMeters: 400,
  },
  {
    name: "I-24 Paducah truck stop",
    kind: "rest_area",
    lane: { from: 6, to: 7 },
    fraction: 0.45,
    radiusMeters: 400,
  },
  {
    name: "I-57 Mattoon truck stop",
    kind: "rest_area",
    lane: { from: 14, to: 15 },
    fraction: 0.55,
    radiusMeters: 400,
  },
  {
    name: "US-50 Austin rest area",
    kind: "rest_area",
    lane: { from: 18, to: 19 },
    fraction: 0.45,
    radiusMeters: 300,
  },
  {
    name: "Cedar Ridge Savannah drop yard",
    kind: "yard",
    lane: { from: 16, to: 17 },
    fraction: 0.04,
    radiusMeters: 500,
  },
] as const;

export type RouteZone = (typeof ROUTE_ZONES)[number];

/** Where a route zone sits: its fraction along the lane's straight line. */
export function routeZonePosition(zone: RouteZone) {
  const from = facilityAt(zone.lane.from);
  const to = facilityAt(zone.lane.to);

  return {
    latitude: from.latitude + (to.latitude - from.latitude) * zone.fraction,
    longitude: from.longitude + (to.longitude - from.longitude) * zone.fraction,
  };
}

/** The route zone on the leg between two fixture facilities, if any. */
export function routeZoneOnLeg(fromFacility: number, toFacility: number) {
  return ROUTE_ZONES.find(
    (zone) => zone.lane.from === fromFacility && zone.lane.to === toFacility
  );
}

const ZONE_DWELL_MINUTES = GEOFENCE_THRESHOLDS.zoneDwellMs / 60_000;

/**
 * The engine's visits to a zone along a seeded trail: wherever the trail
 * waits at the zone's position, within the session; a wait still under way
 * at the last fix stays open.
 */
function trailZoneVisits(
  trail: SeededSessionTrail,
  zoneId: string,
  position: { latitude: number; longitude: number }
): ZoneVisitInsert[] {
  const atZone = (keyframe: { latitude: number; longitude: number }) =>
    keyframe.latitude === position.latitude &&
    keyframe.longitude === position.longitude;

  return trail.keyframes.flatMap((arrival, index) => {
    const departure = trail.keyframes[index + 1];

    if (!(departure && atZone(arrival) && atZone(departure))) {
      return [];
    }

    if (arrival.at >= trail.lastFixAt) {
      return [];
    }

    const enteredAt =
      arrival.at < trail.startedAt ? trail.startedAt : arrival.at;

    const stillThere = departure.at >= trail.lastFixAt;
    const lastInsideAt = stillThere ? trail.lastFixAt : departure.at;

    if (
      lastInsideAt.getTime() - enteredAt.getTime() <
      GEOFENCE_THRESHOLDS.zoneDwellMs
    ) {
      return [];
    }

    return [
      {
        organizationId: trail.organizationId,
        deliveryId: trail.deliveryId,
        sessionId: trail.sessionId,
        zoneId,
        enteredAt,
        confirmedAt: offsetByMinutes(enteredAt, ZONE_DWELL_MINUTES),
        lastInsideAt,
        exitedAt: stillThere ? null : lastInsideAt,
      },
    ];
  });
}

/**
 * The primary company's own places: a drop yard beside a facility its
 * trucks wait at (with the visit the engine recorded there), a rest area,
 * an area its trucks must keep out of, and the rest stops and yard on its
 * lanes (`ROUTE_ZONES`) with the busy day's breaks there. The first yard's
 * visit mirrors a seeded stop stay, so it matches the seeded points the
 * engine already read.
 */
export async function seedZones(
  tx: SeedTx,
  graph: SeededGraph,
  stopVisits: StopVisit[],
  trails: SeededSessionTrail[]
) {
  const organizationId = graph.actors.organizations.primary;
  const createdBy = graph.actors.broker.id;

  const yardStay = stopVisits.find(
    (visit) => visit.organizationId === organizationId && visit.exitedAt
  );

  const yardStop = graph.stops.find((stop) => stop.id === yardStay?.stopId);

  if (!(yardStay && yardStop?.latitude && yardStop.longitude)) {
    throw new Error(
      "The demo seed needs a closed stop visit for the yard zone"
    );
  }

  const fixedZones: ZoneInsert[] = [
    {
      organizationId,
      name: "Cedar Ridge drop yard",
      kind: "yard",
      latitude: yardStop.latitude,
      longitude: yardStop.longitude,
      arrivalRadiusMeters: 600,
      notifyOnEnter: false,
      notifyOnExit: true,
      createdBy,
    },
    {
      organizationId,
      name: "I-20 Exit 44 rest area",
      kind: "rest_area",
      latitude: 33.7236,
      longitude: -84.9312,
      arrivalRadiusMeters: 300,
      notifyOnEnter: false,
      notifyOnExit: false,
      createdBy,
    },
    {
      organizationId,
      name: "Downtown Atlanta — no trucks",
      kind: "restricted",
      latitude: 33.7537,
      longitude: -84.3901,
      arrivalOutline: geographyFromGeoJson(
        rectangleAround(33.7537, -84.3901, 900, 700)
      ),
      notifyOnEnter: true,
      notifyOnExit: false,
      createdBy,
    },
  ];

  const laneZones = ROUTE_ZONES.map(
    (zone): ZoneInsert => ({
      organizationId,
      name: zone.name,
      kind: zone.kind,
      ...routeZonePosition(zone),
      arrivalRadiusMeters: zone.radiusMeters,
      notifyOnEnter: false,
      notifyOnExit: zone.kind === "yard",
      createdBy,
    })
  );

  const zones = await tx
    .insert(organizationZones)
    .values([...fixedZones, ...laneZones])
    .returning({ id: organizationZones.id, name: organizationZones.name });

  const zoneIdOf = (name: string) => {
    const zone = zones.find((candidate) => candidate.name === name);

    if (!zone) {
      throw new Error(`The zone ${name} was not inserted`);
    }

    return zone.id;
  };

  const primaryTrails = trails.filter(
    (trail) => trail.organizationId === organizationId
  );

  const visits: ZoneVisitInsert[] = [
    {
      organizationId,
      deliveryId: yardStay.deliveryId,
      sessionId: yardStay.sessionId,
      zoneId: zoneIdOf("Cedar Ridge drop yard"),
      enteredAt: yardStay.enteredAt,
      confirmedAt: yardStay.confirmedAt,
      lastInsideAt: yardStay.lastInsideAt,
      exitedAt: yardStay.exitedAt,
    },
    ...ROUTE_ZONES.flatMap((zone) =>
      primaryTrails.flatMap((trail) =>
        trailZoneVisits(trail, zoneIdOf(zone.name), routeZonePosition(zone))
      )
    ),
  ];

  await tx.insert(zoneVisits).values(visits);

  return { zones: zones.length, zoneVisits: visits.length };
}
