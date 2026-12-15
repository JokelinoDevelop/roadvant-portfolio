import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import type { RequestEmailDispatch } from "@/core/database/schemas";

import { dispatchActivityId } from "../activity/activity-event";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import {
  DeliveryActivityKind,
  RequestEmailDispatchStatus,
} from "../delivery.enums";
import { EmailDispatchActivityMissingDeliveryError } from "./request-email.exceptions";
import { RequestEmailDispatchRepository } from "./request-email.repository";

type DispatchTransition = Pick<
  RequestEmailDispatch,
  "id" | "requestId" | "updatedAt" | "failureSummary"
>;
type DispatchOutcome =
  | typeof RequestEmailDispatchStatus.Sent
  | typeof RequestEmailDispatchStatus.Failed
  | typeof RequestEmailDispatchStatus.Suppressed;

@Injectable()
export class RequestEmailOutcomeService {
  constructor(
    private readonly emailDispatchRepository: RequestEmailDispatchRepository,
    private readonly activityWriter: ActivityWriterRepository
  ) {}

  @Transactional()
  async markSent(dispatchId: string, claimAttempt: number) {
    const dispatch = await this.emailDispatchRepository.markSent(
      dispatchId,
      claimAttempt
    );

    if (dispatch) {
      await this.appendEvent(dispatch, RequestEmailDispatchStatus.Sent);
    }
  }

  @Transactional()
  async markFailed(dispatchId: string, summary: string, claimAttempt: number) {
    const dispatch = await this.emailDispatchRepository.markFailed(
      dispatchId,
      summary,
      claimAttempt
    );

    if (dispatch) {
      await this.appendEvent(dispatch, RequestEmailDispatchStatus.Failed);
    }
  }

  @Transactional()
  async markSuppressed(dispatchId: string, claimAttempt: number) {
    const dispatch = await this.emailDispatchRepository.markSuppressed(
      dispatchId,
      claimAttempt
    );

    if (dispatch) {
      await this.appendEvent(dispatch, RequestEmailDispatchStatus.Suppressed);
    }
  }

  @Transactional()
  async suppressQueued(requestId: string) {
    const transitions =
      await this.emailDispatchRepository.suppressQueued(requestId);

    await Promise.all(
      transitions.map((dispatch) =>
        this.appendEvent(dispatch, RequestEmailDispatchStatus.Suppressed)
      )
    );
  }

  private async appendEvent(
    dispatch: DispatchTransition,
    status: DispatchOutcome
  ) {
    const deliveryId =
      await this.emailDispatchRepository.findDeliveryIdForRequest(
        dispatch.requestId
      );

    if (!deliveryId) {
      throw new EmailDispatchActivityMissingDeliveryError();
    }

    await this.activityWriter.append({
      id: dispatchActivityId(dispatch.id, status),
      deliveryId,
      occurredAt: dispatch.updatedAt,
      actorId: null,
      details: {
        kind: DeliveryActivityKind.EmailDispatch,
        requestId: dispatch.requestId,
        status,
        failureSummary: dispatch.failureSummary,
      },
    });
  }
}
