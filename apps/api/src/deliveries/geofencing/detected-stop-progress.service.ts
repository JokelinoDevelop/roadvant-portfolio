import { Injectable } from "@nestjs/common";

import { StopMilestoneType } from "../delivery.enums";
import { canRecordStopProgress } from "../delivery/delivery.policy";
import { MilestonesService } from "../stops/milestones.service";
import { StopVisitsRepository } from "./stop-visits.repository";
import type { EvaluationSession } from "./visit-consequences.service";

export type DetectionState = NonNullable<
  Awaited<ReturnType<StopVisitsRepository["findDetectionState"]>>
>;

type ProgressStop = Awaited<
  ReturnType<StopVisitsRepository["findStops"]>
>[number];

/** Latest departure among the stops planned before `next`, if any. */
function previousDeparture(stops: ProgressStop[], next: ProgressStop) {
  let latest: Date | null = null;

  for (const stop of stops) {
    if (
      stop.position < next.position &&
      stop.departedAt &&
      (!latest || stop.departedAt > latest)
    ) {
      latest = stop.departedAt;
    }
  }

  return latest;
}

/**
 * Records arrivals and departures from visits (Part B). The next stop in
 * plan order (the first not departed) gets its arrival from the first
 * confirmed visit since the previous stop's departure, and its departure
 * from the first visit closed after its arrival. Repeats while that advances
 * the next stop, so a backlog catches up in one evaluation. State-based and
 * idempotent: a person's entry is never overwritten (`recordDetected`
 * rechecks under the lock), and a stop that is not next is never recorded.
 */
@Injectable()
export class DetectedStopProgressService {
  constructor(
    private readonly visits: StopVisitsRepository,
    private readonly milestones: MilestonesService
  ) {}

  /**
   * Call under the delivery lock, after visits were written.
   * @returns whether a milestone was recorded (the next stop may have changed).
   */
  async reconcile(session: EvaluationSession): Promise<boolean> {
    let recorded = false;
    const stops = await this.visits.findStops(session.deliveryId);

    // Each step records one milestone; two per stop at most.
    for (let step = 0; step < stops.length * 2; step += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each step reads the stops the previous one changed.
      const advanced = await this.recordNextMilestone(session);

      if (!advanced) {
        break;
      }

      recorded = true;
    }

    return recorded;
  }

  /**
   * Whether detection may record progress for this session's delivery now:
   * the organization has it on, the delivery accepts progress and the
   * session's assignment is accepted and started.
   */
  static mayRecord(state: DetectionState) {
    return (
      state.autoStopProgressEnabled &&
      canRecordStopProgress(state.deliveryStatus) &&
      state.assignmentState === "accepted" &&
      state.assignmentStartedAt !== null
    );
  }

  private async recordNextMilestone(session: EvaluationSession) {
    const stops = await this.visits.findStops(session.deliveryId);
    const next = stops.find((stop) => !stop.departedAt);

    if (!next) {
      return false;
    }

    const detection = { actorId: session.driverId };

    if (!next.arrivedAt) {
      const visit = await this.visits.findFirstConfirmedVisit(
        session.deliveryId,
        next.id,
        previousDeparture(stops, next)
      );

      return (
        visit !== null &&
        this.milestones.recordDetected(
          session.organizationId,
          session.deliveryId,
          next.id,
          StopMilestoneType.Arrival,
          { ...detection, at: visit.enteredAt, visitId: visit.id }
        )
      );
    }

    const exit = await this.visits.findFirstExitAfter(
      session.deliveryId,
      next.id,
      next.arrivedAt
    );

    return (
      exit !== null &&
      this.milestones.recordDetected(
        session.organizationId,
        session.deliveryId,
        next.id,
        StopMilestoneType.Departure,
        { ...detection, at: exit.exitedAt, visitId: exit.id }
      )
    );
  }
}
