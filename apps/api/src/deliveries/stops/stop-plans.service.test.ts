import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";

import {
  createDeliveryRowFixture,
  createDriverRequestRowFixture,
  createStopRowFixture,
} from "../../../test/fixtures/deliveries.fixture";
import { DetentionService } from "../accessorials/detention/detention.service";
import { DeliveriesRepository } from "../delivery/deliveries.repository";
import { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import { StopLocationsService } from "./stop-locations.service";
import { StopPlansRepository } from "./stop-plans.repository";
import { StopPlansService } from "./stop-plans.service";

const ORGANIZATION_ID = "22222222-2222-4222-8222-222222222222";
const DELIVERY_ID = "11111111-1111-4111-8111-111111111111";
const STOP_ID = "44444444-4444-4444-8444-444444444444";
const REQUEST_ID = "66666666-6666-4666-8666-666666666666";

describe(StopPlansService, () => {
  let stopPlans: ReturnType<typeof mock<StopPlansRepository>>;
  let driverRequests: ReturnType<typeof mock<DriverRequestsRepository>>;
  let outbox: ReturnType<typeof mock<OutboxWriter>>;
  let service: StopPlansService;

  function recordedTopics() {
    return outbox.add.mock.calls.map(([topic]) => topic);
  }

  beforeEach(() => {
    const deliveries = mock<DeliveriesRepository>();
    const stopLocations = mock<StopLocationsService>();

    stopPlans = mock<StopPlansRepository>();
    driverRequests = mock<DriverRequestsRepository>();
    outbox = mock<OutboxWriter>();

    deliveries.findByIdForUpdate.mockResolvedValue(createDeliveryRowFixture());
    stopPlans.findCurrent.mockResolvedValue([createStopRowFixture()]);
    stopPlans.hasActiveRequest.mockResolvedValue(true);
    stopPlans.replace.mockResolvedValue({ conflictStopId: null });
    stopLocations.lockForPlan.mockResolvedValue(new Map());

    service = new StopPlansService(
      deliveries,
      stopPlans,
      stopLocations,
      mock<DetentionService>(),
      driverRequests,
      mock<GeofenceShapesService>(),
      outbox
    );
  });

  it("tells the driver who accepted the delivery that its stops changed", async () => {
    driverRequests.findActive.mockResolvedValue(
      createDriverRequestRowFixture({ state: "accepted" })
    );

    await service.update(ORGANIZATION_ID, DELIVERY_ID, STOP_ID, {
      instructions: "Use door 4",
    });

    expect(outbox.add).toHaveBeenCalledWith(
      OUTBOX_TOPICS.driverRequestStopsChanged,
      DELIVERY_ID,
      expect.objectContaining({
        version: 1,
        deliveryId: DELIVERY_ID,
        requestId: REQUEST_ID,
        actorId: null,
      })
    );
  });

  it("does not notify a driver who has only been offered the delivery: the offer shows the new stops", async () => {
    driverRequests.findActive.mockResolvedValue(
      createDriverRequestRowFixture({ state: "pending" })
    );

    await service.update(ORGANIZATION_ID, DELIVERY_ID, STOP_ID, {
      instructions: "Use door 4",
    });

    expect(recordedTopics()).toStrictEqual([
      OUTBOX_TOPICS.deliveryStopsChanged,
    ]);
  });

  it("tells nobody about a plan that did not change, but still records the stop work", async () => {
    driverRequests.findActive.mockResolvedValue(
      createDriverRequestRowFixture({ state: "accepted" })
    );

    await service.update(ORGANIZATION_ID, DELIVERY_ID, STOP_ID, {
      instructions: null,
    });

    expect(stopPlans.replace).not.toHaveBeenCalled();

    expect(recordedTopics()).toStrictEqual([
      OUTBOX_TOPICS.deliveryStopsChanged,
    ]);
  });
});
