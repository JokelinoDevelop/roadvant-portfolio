import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { and, eq } from "drizzle-orm";
import { mock } from "vitest-mock-extended";

import {
  customers,
  deliveries,
  deliveryAccessorials,
  deliveryActivityEvents,
  deliveryStops,
  organizationAccessorialSettings,
  stopProofFiles,
} from "@/core/database/schemas";
import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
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
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { DriverRequestsRepository } from "@/deliveries/driver-requests/driver-requests.repository";
import { StopWarningsRepository } from "@/deliveries/geofencing/stop-warnings.repository";
import { StopWarningsService } from "@/deliveries/geofencing/stop-warnings.service";
import { MilestonesRepository } from "@/deliveries/stops/milestones.repository";
import { MilestonesService } from "@/deliveries/stops/milestones.service";
import { StopLocationsService } from "@/deliveries/stops/stop-locations.service";
import { StopPlansRepository } from "@/deliveries/stops/stop-plans.repository";
import { StopPlansService } from "@/deliveries/stops/stop-plans.service";
import { GeofenceShapesRepository } from "@/geofences/geofence-shapes.repository";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";
import { NotificationRecipientsRepository } from "@/notifications/notification-recipients.repository";
import { NotificationWriterRepository } from "@/notifications/notification-writer.repository";
import { NotificationWriter } from "@/notifications/notification-writer.service";
import { TeamActivityRepository } from "@/teams/activity/team-activity.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";
import { NewCustomerTeamsPolicy } from "@/teams/policies/new-customer-teams.policy";
import { TeamsRepository } from "@/teams/teams.repository";
import { TeamsService } from "@/teams/teams.service";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { createTrackingAssignment } from "../tracking/tracking.fixtures";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

type Assignment = Awaited<ReturnType<typeof createTrackingAssignment>>;

const at = (time: string) => `2026-11-01T${time}:00.000Z`;

async function configureDetention(
  assignment: Assignment,
  values: { detentionRateCents: number; currency?: string }
) {
  await db.insert(organizationAccessorialSettings).values({
    organizationId: assignment.organizationId,
    updatedBy: assignment.driverId,
    ...values,
  });
}

async function addDropoff(assignment: Assignment, appointmentStart?: string) {
  const [stop] = await db
    .insert(deliveryStops)
    .values({
      deliveryId: assignment.deliveryId,
      position: 0,
      type: "dropoff",
      locationName: "Receiver DC",
      street: "1 Dock Rd",
      city: "Joliet",
      country: "US",
      timeZone: "UTC",
      appointmentStart: appointmentStart ? new Date(appointmentStart) : null,
    })
    .returning({ id: deliveryStops.id });

  if (!stop) {
    throw new Error("Stop fixture was not created");
  }

  return stop.id;
}

function detentionRows(stopId: string) {
  return db
    .select()
    .from(deliveryAccessorials)
    .where(eq(deliveryAccessorials.stopId, stopId));
}

async function accessorialActions(deliveryId: string) {
  const events = await db
    .select({ details: deliveryActivityEvents.details })
    .from(deliveryActivityEvents)
    .where(eq(deliveryActivityEvents.deliveryId, deliveryId))
    .orderBy(deliveryActivityEvents.occurredAt);

  return events.flatMap(({ details }) =>
    details.kind === "accessorial" ? [details.action] : []
  );
}

describe("detention sync on milestones (integration)", () => {
  let moduleRef: TestingModule;
  let milestones: MilestonesService;
  let stopPlans: StopPlansService;
  let list: DeliveryListRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      // Post-commit work is not what this test covers.
      { provide: OutboxWriter, useValue: { add: vi.fn() } },
      MilestonesService,
      MilestonesRepository,
      StopWarningsService,
      StopWarningsRepository,
      DeliveriesRepository,
      ActivityWriterRepository,
      DetentionService,
      CarrierDetentionService,
      AccessorialsRepository,
      AccessorialSettingsRepository,
      DeliveryListRepository,
      DeliveryListRowsRepository,
      StopPlansService,
      StopPlansRepository,
      StopLocationsService,
      GeofenceShapesService,
      GeofenceShapesRepository,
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
      NotificationRecipientsRepository,
      NotificationWriterRepository,
      NotificationWriter,
      DriverRequestsRepository,
      // The queue is Redis; these stops never need a lookup scheduled.
      { provide: GeocodingScheduler, useValue: mock<GeocodingScheduler>() },
    ]);

    milestones = moduleRef.get(MilestonesService);
    stopPlans = moduleRef.get(StopPlansService);
    list = moduleRef.get(DeliveryListRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function recordVisit(
    assignment: Assignment,
    stopId: string,
    arrival: string,
    departure: string
  ) {
    await milestones.set(
      assignment.organizationId,
      assignment.deliveryId,
      stopId,
      "arrival",
      arrival,
      assignment.driverId
    );

    await milestones.set(
      assignment.organizationId,
      assignment.deliveryId,
      stopId,
      "departure",
      departure,
      assignment.driverId
    );
  }

  it("creates a pending detention row with the rules snapshotted when departure is recorded", async () => {
    const assignment = await createTrackingAssignment();
    await configureDetention(assignment, { detentionRateCents: 6000 });
    const stopId = await addDropoff(assignment, at("09:00"));

    await recordVisit(assignment, stopId, at("08:30"), at("12:15"));

    await expect(detentionRows(stopId)).resolves.toEqual([
      expect.objectContaining({
        organizationId: assignment.organizationId,
        deliveryId: assignment.deliveryId,
        kind: "detention",
        status: "pending",
        // Counted from the 09:00 appointment, not the early arrival.
        waitStartedAt: new Date(at("09:00")),
        waitEndedAt: new Date(at("12:15")),
        minutes: 75,
        freeMinutes: 120,
        roundingMinutes: 15,
        rateCents: 6000,
        ruleSource: "organization",
        amountCents: 7500,
        currency: "USD",
      }),
    ]);

    await expect(accessorialActions(assignment.deliveryId)).resolves.toEqual([
      "calculated",
    ]);
  });

  it("uses the customer override when the delivery's customer has one", async () => {
    const assignment = await createTrackingAssignment();
    await configureDetention(assignment, { detentionRateCents: 6000 });

    const [delivery] = await db
      .select({ customerId: deliveries.customerId })
      .from(deliveries)
      .where(eq(deliveries.id, assignment.deliveryId));

    await db
      .update(customers)
      .set({ detentionFreeMinutes: 60, detentionRateCents: 9000 })
      .where(eq(customers.id, delivery?.customerId ?? ""));

    const stopId = await addDropoff(assignment);
    await recordVisit(assignment, stopId, at("08:00"), at("10:00"));

    await expect(detentionRows(stopId)).resolves.toEqual([
      expect.objectContaining({
        minutes: 60,
        freeMinutes: 60,
        rateCents: 9000,
        ruleSource: "customer",
        amountCents: 9000,
      }),
    ]);
  });

  it("creates nothing without a configured rate or within free time", async () => {
    const assignment = await createTrackingAssignment();
    const unconfiguredStop = await addDropoff(assignment);
    await recordVisit(assignment, unconfiguredStop, at("08:00"), at("12:00"));

    await expect(detentionRows(unconfiguredStop)).resolves.toEqual([]);

    const configured = await createTrackingAssignment();
    await configureDetention(configured, { detentionRateCents: 6000 });
    const quickStop = await addDropoff(configured);
    await recordVisit(configured, quickStop, at("08:00"), at("10:10"));

    await expect(detentionRows(quickStop)).resolves.toEqual([]);
  });

  it("recalculates a pending row from its snapshot when the timestamps are corrected", async () => {
    const assignment = await createTrackingAssignment();
    await configureDetention(assignment, { detentionRateCents: 6000 });
    const stopId = await addDropoff(assignment);
    await recordVisit(assignment, stopId, at("08:00"), at("11:00"));

    // A later rate change must not reach the existing charge.
    await db
      .update(organizationAccessorialSettings)
      .set({ detentionRateCents: 12_000 })
      .where(
        eq(
          organizationAccessorialSettings.organizationId,
          assignment.organizationId
        )
      );

    await milestones.set(
      assignment.organizationId,
      assignment.deliveryId,
      stopId,
      "departure",
      at("12:00"),
      assignment.driverId
    );

    await expect(detentionRows(stopId)).resolves.toEqual([
      expect.objectContaining({
        status: "pending",
        minutes: 120,
        rateCents: 6000,
        amountCents: 12_000,
      }),
    ]);

    // Clearing the departure leaves no known wait, so the charge goes.
    await milestones.set(
      assignment.organizationId,
      assignment.deliveryId,
      stopId,
      "departure",
      null,
      assignment.driverId
    );

    await expect(detentionRows(stopId)).resolves.toEqual([]);

    await expect(accessorialActions(assignment.deliveryId)).resolves.toEqual([
      "calculated",
      "recalculated",
      "removed",
    ]);
  });

  it("never changes an approved row when the timestamps are corrected", async () => {
    const assignment = await createTrackingAssignment();
    await configureDetention(assignment, { detentionRateCents: 6000 });
    const stopId = await addDropoff(assignment);
    await recordVisit(assignment, stopId, at("08:00"), at("11:00"));

    const decidedAt = new Date(at("13:00"));

    await db
      .update(deliveryAccessorials)
      .set({ status: "approved", decidedAt, decidedBy: assignment.driverId })
      .where(eq(deliveryAccessorials.stopId, stopId));

    await milestones.set(
      assignment.organizationId,
      assignment.deliveryId,
      stopId,
      "departure",
      at("09:00"),
      assignment.driverId
    );

    await expect(detentionRows(stopId)).resolves.toEqual([
      expect.objectContaining({
        status: "approved",
        minutes: 60,
        amountCents: 6000,
        waitEndedAt: new Date(at("11:00")),
        decidedAt,
      }),
    ]);

    await expect(accessorialActions(assignment.deliveryId)).resolves.toEqual([
      "calculated",
    ]);
  });

  it("lists a completed load with a pending charge under To close out until it is decided", async () => {
    const assignment = await createTrackingAssignment();
    await configureDetention(assignment, { detentionRateCents: 6000 });
    const stopId = await addDropoff(assignment);
    await recordVisit(assignment, stopId, at("08:00"), at("11:00"));

    const closeOutKinds = async () => {
      const page = await list.list(
        assignment.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          page: 1,
          pageSize: 25,
          sort: "desc",
          sortBy: "updatedAt",
          view: "closeout",
        }
      );

      // The fixture load has no proof of delivery; that rule is tested elsewhere.
      return {
        count: page.closeOutCount,
        reasons: page.data.flatMap((row) =>
          row.attentionReasons
            .map((reason) => reason.kind)
            .filter((kind) => kind !== "missing_proof_of_delivery")
        ),
      };
    };

    // Still active: pending charges wait until the load is delivered.
    await expect(closeOutKinds()).resolves.toEqual({ count: 0, reasons: [] });

    await db
      .update(deliveries)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(deliveries.id, assignment.deliveryId));

    await expect(closeOutKinds()).resolves.toEqual({
      count: 1,
      reasons: ["detention_to_review"],
    });

    await db
      .update(deliveryAccessorials)
      .set({
        status: "waived",
        decidedAt: new Date(),
        decidedBy: assignment.driverId,
      })
      .where(
        and(
          eq(deliveryAccessorials.stopId, stopId),
          eq(deliveryAccessorials.kind, "detention")
        )
      );

    await expect(closeOutKinds()).resolves.toEqual({ count: 1, reasons: [] });
  });

  it("recalculates a pending row when the stop's appointment moves", async () => {
    const assignment = await createTrackingAssignment();
    await configureDetention(assignment, { detentionRateCents: 6000 });
    const stopId = await addDropoff(assignment);
    await recordVisit(assignment, stopId, at("08:00"), at("12:00"));

    // Waiting before a 10:00 appointment is free: 2 h counted, none billable.
    await stopPlans.update(
      assignment.organizationId,
      assignment.deliveryId,
      stopId,
      {
        appointmentStart: at("10:00"),
      }
    );

    await expect(detentionRows(stopId)).resolves.toEqual([]);

    await stopPlans.update(
      assignment.organizationId,
      assignment.deliveryId,
      stopId,
      {
        appointmentStart: at("09:00"),
      }
    );

    await expect(detentionRows(stopId)).resolves.toEqual([
      expect.objectContaining({ minutes: 60, amountCents: 6000 }),
    ]);
  });

  it("archives rather than deletes a removed stop that carries a charge", async () => {
    const assignment = await createTrackingAssignment();
    const stopId = await addDropoff(assignment);
    const fileId = randomUUID();

    await db.insert(stopProofFiles).values({
      id: fileId,
      stopId,
      deliveryId: assignment.deliveryId,
      requestId: assignment.requestId,
      kind: "lumper_receipt",
      contentType: "image/jpeg",
      byteSize: 1000,
      objectKey: `proof/${fileId}.jpg`,
      status: "uploaded",
      uploadedAt: new Date(),
      uploadedBy: assignment.driverId,
    });

    await db.insert(deliveryAccessorials).values({
      organizationId: assignment.organizationId,
      deliveryId: assignment.deliveryId,
      stopId,
      kind: "lumper",
      status: "billed",
      amountCents: 18_500,
      currency: "USD",
      receiptFileId: fileId,
      decidedAt: new Date(),
      decidedBy: assignment.driverId,
    });

    await stopPlans.remove(
      assignment.organizationId,
      assignment.deliveryId,
      stopId
    );

    const [stop] = await db
      .select({ archivedAt: deliveryStops.archivedAt })
      .from(deliveryStops)
      .where(eq(deliveryStops.id, stopId));

    expect(stop?.archivedAt).toBeInstanceOf(Date);

    await expect(detentionRows(stopId)).resolves.toEqual([
      expect.objectContaining({ kind: "lumper", status: "billed" }),
    ]);
  });
});
