import type {
  Delivery,
  DeliveryStop,
  DriverRequest,
} from "@/core/database/schemas";

const CREATED_AT = new Date("2026-11-01T08:00:00Z");

/** A delivery row as Drizzle returns it, for unit tests of delivery services. */
export function createDeliveryRowFixture(
  overrides: Partial<Delivery> = {}
): Delivery {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    organizationId: "22222222-2222-4222-8222-222222222222",
    customerId: "33333333-3333-4333-8333-333333333333",
    loadNumber: "LOAD-1",
    customerReference: null,
    carrierReference: null,
    notes: null,
    rateCents: null,
    carrierId: null,
    rosterDriverId: null,
    carrierRateCents: null,
    driverPayCents: null,
    carrierDetentionFreeMinutes: null,
    carrierDetentionRateCents: null,
    truckNumber: null,
    trailerNumber: null,
    equipmentType: null,
    trailerLengthFt: null,
    weightLb: null,
    palletCount: null,
    drivingDistanceMeters: null,
    drivingLegDistancesMeters: null,
    drivingDurationSeconds: null,
    drivingDistanceRouteKey: null,
    status: "active",
    createdBy: "77777777-7777-4777-8777-777777777777",
    completedAt: null,
    completedBy: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelledAssignmentId: null,
    attentionSnoozedUntil: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

/** A current stop row of `createDeliveryRowFixture`'s delivery. */
export function createStopRowFixture(
  overrides: Partial<DeliveryStop> = {}
): DeliveryStop {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    deliveryId: "11111111-1111-4111-8111-111111111111",
    position: 0,
    type: "pickup",
    locationName: "Origin",
    street: "1 Main",
    city: "Skopje",
    region: null,
    postalCode: null,
    country: "MK",
    timeZone: "UTC",
    appointmentStart: null,
    appointmentEnd: null,
    instructions: null,
    customerLocationId: null,
    latitude: null,
    longitude: null,
    geocodeStatus: "pending",
    geoPosition: null,
    arrivalRadiusMeters: null,
    arrivalOutline: null,
    arrivalSource: null,
    departureSource: null,
    arrivalVisitId: null,
    departureVisitId: null,
    arrivalFarFromStopAt: null,
    visitedOutOfOrderAt: null,
    arrivedAt: null,
    departedAt: null,
    archivedAt: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

/** A driver request on `createDeliveryRowFixture`'s delivery. */
export function createDriverRequestRowFixture(
  overrides: Partial<DriverRequest> = {}
): DriverRequest {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    deliveryId: "11111111-1111-4111-8111-111111111111",
    email: "driver@example.com",
    matchedUserId: null,
    state: "pending",
    senderId: "77777777-7777-4777-8777-777777777777",
    carrierId: null,
    carrierDetentionFreeMinutes: null,
    carrierDetentionRateCents: null,
    expiresAt: null,
    seenAt: null,
    sentAt: CREATED_AT,
    acceptedAt: null,
    acceptedBy: null,
    startedAt: null,
    cancelledAt: null,
    cancelledBy: null,
    declinedAt: null,
    declinedBy: null,
    revokedAt: null,
    revokedBy: null,
    transitionedBy: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}
