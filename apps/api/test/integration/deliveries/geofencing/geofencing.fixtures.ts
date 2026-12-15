import { randomUUID } from "node:crypto";

import type { GeofenceShape } from "@roadvant/shared/geofence";
import { asc, eq } from "drizzle-orm";

import {
  deliveryStops,
  deliveryTrackingPoints,
  members,
  organizations,
  stopVisits,
  users,
} from "@/core/database/schemas";
import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";
import { OrganizationLockRepository } from "@/core/organization-lock/organization-lock.repository";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { CustomersRepository } from "@/customers/customers.repository";
import { CustomersService } from "@/customers/customers.service";
import { CustomerLocationsRepository } from "@/customers/locations/customer-locations.repository";
import { CustomerLocationsService } from "@/customers/locations/customer-locations.service";
import { CustomerLocationPolicy } from "@/customers/policies/customer-location.policy";
import { CustomerPolicy } from "@/customers/policies/customer.policy";
import { AccessorialsRepository } from "@/deliveries/accessorials/accessorials.repository";
import { CarrierDetentionService } from "@/deliveries/accessorials/detention/carrier-detention.service";
import { DetentionService } from "@/deliveries/accessorials/detention/detention.service";
import { AccessorialSettingsRepository } from "@/deliveries/accessorials/settings/accessorial-settings.repository";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import { DeliveryLocksRepository } from "@/deliveries/delivery/delivery-locks.repository";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { ContainmentRepository } from "@/deliveries/geofencing/containment.repository";
import { DetectedStopProgressService } from "@/deliveries/geofencing/detected-stop-progress.service";
import { GeofenceSessionsRepository } from "@/deliveries/geofencing/geofence-sessions.repository";
import { StopVisitsRepository } from "@/deliveries/geofencing/stop-visits.repository";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";
import { StopWarningsRepository } from "@/deliveries/geofencing/stop-warnings.repository";
import { StopWarningsService } from "@/deliveries/geofencing/stop-warnings.service";
import { VisitConsequencesService } from "@/deliveries/geofencing/visit-consequences.service";
import { VisitReplayService } from "@/deliveries/geofencing/visit-replay.service";
import { VisitTracks } from "@/deliveries/geofencing/visit-tracks";
import { VisitWriter } from "@/deliveries/geofencing/visit-writer.service";
import { ZoneAlertsService } from "@/deliveries/geofencing/zone-alerts.service";
import { ZoneVisitsRepository } from "@/deliveries/geofencing/zone-visits.repository";
import { MilestonesRepository } from "@/deliveries/stops/milestones.repository";
import { MilestonesService } from "@/deliveries/stops/milestones.service";
import { arrivalAreaValues } from "@/geofences/arrival-area.sql";
import { GeofenceShapesRepository } from "@/geofences/geofence-shapes.repository";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";
import { TeamActivityRepository } from "@/teams/activity/team-activity.repository";
import { NewCustomerTeamsPolicy } from "@/teams/policies/new-customer-teams.policy";
import { TeamsRepository } from "@/teams/teams.repository";
import { TeamsService } from "@/teams/teams.service";

import { db } from "../../../helpers/test-database";
import { INLINE_DELIVERY_EVENT_PROVIDERS } from "../../helpers/inline-delivery-events";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "../tracking/tracking.fixtures";

export const SESSION_START = Date.parse("2026-10-29T12:00:00.000Z");

const METERS_PER_DEGREE = 111_320;

export type Place = { latitude: number; longitude: number };

/** A position `north` and `east` meters from `place` (small offsets). */
export function offset(place: Place, north: number, east = 0): Place {
  return {
    latitude: place.latitude + north / METERS_PER_DEGREE,
    longitude:
      place.longitude +
      east / (METERS_PER_DEGREE * Math.cos((place.latitude * Math.PI) / 180)),
  };
}

export type StopSpec = Place & { arrivalArea?: GeofenceShape | null };

/** An active delivery with a tracking session and resolved stops, in its own organization. */
export async function createGeofenceScenario(
  stops: StopSpec[],
  driverId?: string
) {
  const session = await createTrackingAssignment(driverId);
  await insertTrackingSession(session);

  const inserted = await db
    .insert(deliveryStops)
    .values(
      stops.map((stop, position) => ({
        deliveryId: session.deliveryId,
        position,
        type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
        locationName: `Stop ${position + 1}`,
        timeZone: "UTC",
        latitude: stop.latitude,
        longitude: stop.longitude,
        geocodeStatus: "resolved" as const,
        ...arrivalAreaValues(stop.arrivalArea ?? null),
      }))
    )
    .returning({ id: deliveryStops.id });

  return { session, stopIds: inserted.map((stop) => stop.id) };
}

export type PointSpec = Place & {
  sequence: number;
  /** Minutes after the session start. */
  minute: number;
  accuracy?: number;
  /** When the server received it; defaults to now. */
  receivedAt?: Date;
};

export async function insertPoints(sessionId: string, points: PointSpec[]) {
  if (points.length === 0) {
    return;
  }

  await db.insert(deliveryTrackingPoints).values(
    points.map((point) => {
      const capturedAt = new Date(SESSION_START + point.minute * 60_000);

      return {
        sessionId,
        sequence: point.sequence,
        clientCapturedAt: capturedAt,
        capturedAt,
        receivedAt: point.receivedAt ?? new Date(),
        latitude: point.latitude,
        longitude: point.longitude,
        accuracy: point.accuracy ?? 8,
      };
    })
  );
}

/** A truck arriving at `stop`, staying `stayMinutes`, then leaving, one fix a minute. */
export function visitTrack(
  stop: Place,
  options: { startMinute: number; firstSequence: number; stayMinutes: number }
): PointSpec[] {
  const approach = [offset(stop, 2000), offset(stop, 800)];

  const stay = Array.from({ length: options.stayMinutes + 1 }, (_, index) =>
    offset(stop, (index % 3) * 10)
  );

  const leave = [offset(stop, -800), offset(stop, -2000), offset(stop, -4000)];

  return [...approach, ...stay, ...leave].map((place, index) => ({
    ...place,
    sequence: options.firstSequence + index,
    minute: options.startMinute + index,
  }));
}

/** Switches automatic arrivals off, so confirmed visits show in the activity instead. */
export async function switchDetectionOff(organizationId: string) {
  await db
    .update(organizations)
    .set({ autoStopProgressEnabled: false })
    .where(eq(organizations.id, organizationId));
}

/** Makes the organization's owner a member who reads deliveries (and gets told). */
export async function addOwnerMembership(
  organizationId: string,
  userId: string
) {
  await db.insert(members).values({ organizationId, userId, role: "owner" });
}

/** A driver account apart from the organization's owner. */
export async function createDriverUser() {
  const id = randomUUID();

  const [driver] = await db
    .insert(users)
    .values({ name: `Driver ${id}`, email: `${id}@driver.roadvant.test` })
    .returning({ id: users.id });

  if (!driver) {
    throw new Error("Driver fixture was not created");
  }

  return driver.id;
}

export function visitsOf(deliveryId: string) {
  return db
    .select({
      stopId: stopVisits.stopId,
      enteredAt: stopVisits.enteredAt,
      confirmedAt: stopVisits.confirmedAt,
      lastInsideAt: stopVisits.lastInsideAt,
      exitedAt: stopVisits.exitedAt,
    })
    .from(stopVisits)
    .where(eq(stopVisits.deliveryId, deliveryId))
    .orderBy(asc(stopVisits.enteredAt));
}

/** The geofence engine with its consequences, as the API module wires them. */
export const GEOFENCE_ENGINE_PROVIDERS = [
  // Delivery facts become notifications at once; queue work is only recorded.
  ...INLINE_DELIVERY_EVENT_PROVIDERS,
  CustomerLocationsService,
  CustomerLocationsRepository,
  CustomerLocationPolicy,
  CustomersService,
  CustomersRepository,
  CustomerPolicy,
  TeamsService,
  TeamsRepository,
  TeamActivityRepository,
  NewCustomerTeamsPolicy,
  GeofenceShapesService,
  GeofenceShapesRepository,
  // Saving a facility queues geocoding; the queue is outside this boundary.
  { provide: GeocodingScheduler, useValue: { schedule: vi.fn() } },
  StopVisitsService,
  StopVisitsRepository,
  GeofenceSessionsRepository,
  VisitWriter,
  ZoneAlertsService,
  ZoneVisitsRepository,
  ContainmentRepository,
  VisitTracks,
  VisitReplayService,
  VisitConsequencesService,
  DetectedStopProgressService,
  ActivityWriterRepository,
  DeliveryTransactionsService,
  DeliveryLocksRepository,
  OrganizationLockService,
  OrganizationLockRepository,
  MilestonesService,
  MilestonesRepository,
  StopWarningsService,
  StopWarningsRepository,
  DeliveriesRepository,
  DetentionService,
  CarrierDetentionService,
  AccessorialsRepository,
  AccessorialSettingsRepository,
];
