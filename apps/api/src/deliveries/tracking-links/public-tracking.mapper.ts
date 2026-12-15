import { DeliveryStatus } from "../delivery.enums";
import type { PublicTrackingResponse } from "./dto/public-tracking.dto";

/** Two decimal places is about 1.1 km north-south, coarser than a street. */
const COARSE_COORDINATE_FACTOR = 100;

export function toCoarseCoordinate(value: number) {
  return (
    Math.round(value * COARSE_COORDINATE_FACTOR) / COARSE_COORDINATE_FACTOR
  );
}

function toCoarsePoint(point: { latitude: number; longitude: number }) {
  return {
    latitude: toCoarseCoordinate(point.latitude),
    longitude: toCoarseCoordinate(point.longitude),
  };
}

export type PublicTrackingSnapshot = {
  organizationName: string;
  customerReference: string | null;
  status: PublicTrackingResponse["status"];
  stops: {
    type: "pickup" | "dropoff";
    city: string | null;
    region: string | null;
    timeZone: string;
    appointmentStart: Date | null;
    appointmentEnd: Date | null;
    arrivedAt: Date | null;
    departedAt: Date | null;
    latitude: number | null;
    longitude: number | null;
  }[];
  latestPoint: { latitude: number; longitude: number; capturedAt: Date } | null;
  /** The live estimate for the next stop; null when unknown or too old. */
  liveEtaAt: Date | null;
  /** The estimate in the last delay notice about the next stop. */
  toldEtaAt: Date | null;
  contactPhone: string | null;
  contactEmail: string | null;
};

/**
 * The only place that decides what a link holder may see. It copies named
 * fields (never spreads a row), omits street addresses, location names,
 * instructions and everything about drivers, and coarsens every coordinate.
 */
export function toPublicTracking(
  snapshot: PublicTrackingSnapshot,
  now: Date
): PublicTrackingResponse {
  const isActive = snapshot.status === DeliveryStatus.Active;

  const routeLine = snapshot.stops.flatMap((stop) =>
    stop.latitude === null || stop.longitude === null
      ? []
      : [toCoarsePoint({ latitude: stop.latitude, longitude: stop.longitude })]
  );

  return {
    organizationName: snapshot.organizationName,
    reference: snapshot.customerReference,
    status: snapshot.status,
    generatedAt: now,
    stops: snapshot.stops.map((stop) => ({
      type: stop.type,
      city: stop.city,
      region: stop.region,
      timeZone: stop.timeZone,
      appointmentStart: stop.appointmentStart,
      appointmentEnd: stop.appointmentEnd,
      arrivedAt: stop.arrivedAt,
      departedAt: stop.departedAt,
    })),
    position:
      isActive && snapshot.latestPoint
        ? {
            ...toCoarsePoint(snapshot.latestPoint),
            ageSeconds: Math.max(
              0,
              Math.floor(
                (now.getTime() - snapshot.latestPoint.capturedAt.getTime()) /
                  1000
              )
            ),
          }
        : null,
    routeLine: routeLine.length >= 2 ? routeLine : [],
    etaAt: isActive ? expectedArrival(snapshot, now) : null,
    contact: {
      email: filled(snapshot.contactEmail),
      phone: filled(snapshot.contactPhone),
    },
  };
}

/** A contact field cleared in settings is saved blank: that is no contact. */
function filled(value: string | null) {
  return value?.trim() || null;
}

/** The live estimate wins; a time the customer was told counts while ahead. */
function expectedArrival(
  { liveEtaAt, toldEtaAt }: PublicTrackingSnapshot,
  now: Date
) {
  if (liveEtaAt) {
    return liveEtaAt;
  }

  return toldEtaAt && toldEtaAt > now ? toldEtaAt : null;
}
