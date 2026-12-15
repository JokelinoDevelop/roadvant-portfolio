import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { cancellationEmailActivitySchema } from "../activity/activity.schema";
import { CancellationEmailActivityMissingDeliveryError } from "./driver-cancellation-email.exceptions";
import { DriverCancellationEmailRepository } from "./driver-cancellation-email.repository";

type OutcomeRow = NonNullable<
  Awaited<ReturnType<DriverCancellationEmailRepository["finish"]>>
>;

@Injectable()
export class DriverCancellationEmailOutcomeService {
  constructor(
    private readonly emails: DriverCancellationEmailRepository,
    private readonly activity: ActivityWriterRepository
  ) {}

  @Transactional()
  async markSent(requestId: string, attempt: number) {
    await this.appendOutcome(
      await this.emails.finish(requestId, attempt, "sent", null)
    );
  }

  @Transactional()
  async markFailed(requestId: string, attempt: number, summary: string) {
    await this.appendOutcome(
      await this.emails.finish(requestId, attempt, "failed", summary)
    );
  }

  /** Terminal state and immutable activity commit together, guarded against a live/newer claim. */
  @Transactional()
  async finishRecovery(requestId: string) {
    await this.appendOutcome(
      await this.emails.finishRecoverable(
        requestId,
        "Email delivery could not be confirmed after 3 attempts"
      )
    );
  }

  private async appendOutcome(outcome: OutcomeRow | null) {
    if (!outcome) {
      return;
    }

    const deliveryId = await this.emails.findDeliveryId(outcome.requestId);

    if (!deliveryId) {
      throw new CancellationEmailActivityMissingDeliveryError();
    }

    const details = cancellationEmailActivitySchema.parse({
      kind: "cancellation_email",
      requestId: outcome.requestId,
      status: outcome.status,
      failureSummary: outcome.failureSummary,
    });

    await this.activity.append({
      id: `cancellation-email:${outcome.requestId}:${details.status}`,
      deliveryId,
      actorId: null,
      occurredAt: outcome.updatedAt,
      details,
    });
  }
}
