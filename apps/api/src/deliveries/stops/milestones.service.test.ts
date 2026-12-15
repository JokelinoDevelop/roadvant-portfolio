import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import {
  createDeliveryRowFixture,
  createStopRowFixture,
} from "../../../test/fixtures/deliveries.fixture";
import { DetentionService } from "../accessorials/detention/detention.service";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveriesRepository } from "../delivery/deliveries.repository";
import { StopWarningsService } from "../geofencing/stop-warnings.service";
import { MilestonesRepository } from "./milestones.repository";
import { MilestonesService } from "./milestones.service";
import {
  DeliveryMilestonesCannotBeChangedException,
  StopArrivalRequiredBeforeDepartureException,
  StopMilestoneAlreadyRecordedException,
} from "./stops.exceptions";

const ORGANIZATION_ID = "22222222-2222-4222-8222-222222222222";
const DELIVERY_ID = "11111111-1111-4111-8111-111111111111";
const STOP_ID = "44444444-4444-4444-8444-444444444444";
const BROKER_ID = "88888888-8888-4888-8888-888888888888";
const DRIVER_ID = "99999999-9999-4999-8999-999999999999";
const ARRIVED_AT = "2026-11-20T10:00:00.000Z";

describe(MilestonesService, () => {
  let deliveries: ReturnType<typeof mock<DeliveriesRepository>>;
  let milestones: ReturnType<typeof mock<MilestonesRepository>>;
  let outbox: ReturnType<typeof mock<OutboxWriter>>;
  let service: MilestonesService;

  /** The topics this change recorded in the outbox, in order. */
  function recordedTopics() {
    return outbox.add.mock.calls.map(([topic]) => topic);
  }

  beforeEach(() => {
    deliveries = mock<DeliveriesRepository>();
    milestones = mock<MilestonesRepository>();
    outbox = mock<OutboxWriter>();

    deliveries.findByIdForUpdate.mockResolvedValue(createDeliveryRowFixture());
    milestones.findStopForUpdate.mockResolvedValue(createStopRowFixture());
    milestones.hasHistory.mockResolvedValue(false);

    milestones.setMilestone.mockResolvedValue({
      id: "history-1",
      occurredAt: new Date(ARRIVED_AT),
    });

    service = new MilestonesService(
      deliveries,
      milestones,
      mock<ActivityWriterRepository>(),
      mock<DetentionService>(),
      mock<StopWarningsService>(),
      outbox
    );
  });

  describe("recording an arrival", () => {
    it("records the first arrival as a fact the organization is told about", async () => {
      await service.set(
        ORGANIZATION_ID,
        DELIVERY_ID,
        STOP_ID,
        "arrival",
        ARRIVED_AT,
        BROKER_ID
      );

      expect(outbox.add).toHaveBeenCalledWith(
        OUTBOX_TOPICS.stopArrived,
        DELIVERY_ID,
        {
          version: 1,
          deliveryId: DELIVERY_ID,
          stopId: STOP_ID,
          actorId: BROKER_ID,
        }
      );
    });

    it("records no arrival fact for a correction or a departure", async () => {
      milestones.findStopForUpdate.mockResolvedValue(
        createStopRowFixture({ arrivedAt: new Date(ARRIVED_AT) })
      );

      // A corrected arrival, then a departure: neither is a first arrival.
      await service.set(
        ORGANIZATION_ID,
        DELIVERY_ID,
        STOP_ID,
        "arrival",
        "2026-11-20T09:55:00.000Z",
        BROKER_ID
      );

      await service.set(
        ORGANIZATION_ID,
        DELIVERY_ID,
        STOP_ID,
        "departure",
        "2026-11-20T11:00:00.000Z",
        BROKER_ID
      );

      expect(recordedTopics()).not.toContain(OUTBOX_TOPICS.stopArrived);

      // Both still move the next stop, so its route and geofences refresh.
      expect(recordedTopics()).toStrictEqual([
        OUTBOX_TOPICS.deliveryNextStopChanged,
        OUTBOX_TOPICS.deliveryNextStopChanged,
      ]);
    });

    it("writes nothing when the time is the instant already stored", async () => {
      milestones.findStopForUpdate.mockResolvedValue(
        createStopRowFixture({ arrivedAt: new Date(ARRIVED_AT) })
      );

      await service.set(
        ORGANIZATION_ID,
        DELIVERY_ID,
        STOP_ID,
        "arrival",
        "2026-11-20T12:00:00+02:00",
        BROKER_ID
      );

      expect(milestones.setMilestone).not.toHaveBeenCalled();
      expect(outbox.add).not.toHaveBeenCalled();
    });

    it("refuses changes once the delivery is completed or cancelled", async () => {
      for (const status of ["completed", "cancelled"] as const) {
        deliveries.findByIdForUpdate.mockResolvedValue(
          createDeliveryRowFixture({ status })
        );

        // oxlint-disable-next-line eslint/no-await-in-loop -- One status after the other on the same mocks.
        await expect(
          service.set(
            ORGANIZATION_ID,
            DELIVERY_ID,
            STOP_ID,
            "arrival",
            ARRIVED_AT,
            BROKER_ID
          )
        ).rejects.toBeInstanceOf(DeliveryMilestonesCannotBeChangedException);
      }

      expect(milestones.setMilestone).not.toHaveBeenCalled();
    });
  });

  describe("a driver's tap", () => {
    it("confirms a detected time without changing it or telling anyone again", async () => {
      milestones.findStopForUpdate.mockResolvedValue(
        createStopRowFixture({
          arrivedAt: new Date(ARRIVED_AT),
          arrivalSource: "detected",
        })
      );

      await service.recordDriver(
        ORGANIZATION_ID,
        DELIVERY_ID,
        STOP_ID,
        "arrival",
        DRIVER_ID
      );

      expect(milestones.confirmMilestone).toHaveBeenCalledWith(
        STOP_ID,
        "arrival",
        new Date(ARRIVED_AT),
        DRIVER_ID
      );

      expect(milestones.setMilestone).not.toHaveBeenCalled();
      expect(outbox.add).not.toHaveBeenCalled();
    });

    it.each(["driver", "broker"] as const)(
      "refuses a second tap after the %s recorded the time",
      async (source) => {
        milestones.findStopForUpdate.mockResolvedValue(
          createStopRowFixture({
            arrivedAt: new Date(ARRIVED_AT),
            arrivalSource: source,
          })
        );

        await expect(
          service.recordDriver(
            ORGANIZATION_ID,
            DELIVERY_ID,
            STOP_ID,
            "arrival",
            DRIVER_ID
          )
        ).rejects.toBeInstanceOf(StopMilestoneAlreadyRecordedException);

        expect(milestones.confirmMilestone).not.toHaveBeenCalled();
        expect(milestones.setMilestone).not.toHaveBeenCalled();
      }
    );

    it("refuses a departure before any arrival", async () => {
      await expect(
        service.recordDriver(
          ORGANIZATION_ID,
          DELIVERY_ID,
          STOP_ID,
          "departure",
          DRIVER_ID
        )
      ).rejects.toBeInstanceOf(StopArrivalRequiredBeforeDepartureException);

      expect(milestones.setMilestone).not.toHaveBeenCalled();
    });
  });

  describe("a detected time", () => {
    it("leaves a time a person cleared empty", async () => {
      milestones.wasClearedByPerson.mockResolvedValue(true);

      const recorded = await service.recordDetected(
        ORGANIZATION_ID,
        DELIVERY_ID,
        STOP_ID,
        "arrival",
        { at: new Date(ARRIVED_AT), visitId: "visit-1", actorId: DRIVER_ID }
      );

      expect(recorded).toBeFalsy();
      expect(milestones.setMilestone).not.toHaveBeenCalled();
      expect(outbox.add).not.toHaveBeenCalled();
    });
  });
});
