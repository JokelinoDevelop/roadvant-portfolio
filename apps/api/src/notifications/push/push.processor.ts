import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { notificationContentSchema } from "@roadvant/shared/notifications";
import type { Job } from "bullmq";
import type { ExpoPushMessage, ExpoPushTicket } from "expo-server-sdk";
import { z } from "zod";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { DriverPushTokensService } from "@/driver/push/driver-push-tokens.service";

import { ExpoPushClient } from "./expo-push.client";
import { driverPushText, isDriverNotification } from "./push-copy";
import type { DriverNotificationContent } from "./push-copy";
import { PushRejectedError } from "./push.exceptions";
import {
  PUSH_ATTEMPTS,
  PUSH_QUEUE,
  PUSH_RECEIPTS_JOB,
  PushQueue,
} from "./push.queue";
import type { PushTicketRef } from "./push.queue";
import { PUSH_RECONCILE_JOB, PushReconciler } from "./push.reconciler";
import { PushRepository } from "./push.repository";

/** The Android channel the app creates for these notifications. */
export const DRIVER_PUSH_CHANNEL_ID = "deliveries";

const sendJobSchema = z.object({ pushId: z.uuid() });

const receiptsJobSchema = z.object({
  tickets: z.array(
    z.object({ ticketId: z.string().min(1), pushTokenId: z.uuid() })
  ),
});

type PushAttempt = { pushId: string; notificationId: string };

type Token = { id: string; token: string };

/**
 * Sends driver pushes through Expo, and later checks their receipts. Dead
 * tokens are forgotten; other failures retry with backoff and are recorded
 * as failed once attempts run out. Logs carry ids only.
 */
// 10: one Expo HTTP call per push, far below Expo's rate limit.
@Processor(PUSH_QUEUE, { concurrency: 10 })
@Injectable()
export class PushProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(PushProcessor.name);

  constructor(
    private readonly pushes: PushRepository,
    private readonly queue: PushQueue,
    private readonly tokens: DriverPushTokensService,
    private readonly expo: ExpoPushClient,
    private readonly reconciler: PushReconciler
  ) {
    super();
  }

  async process(job: Job<unknown>) {
    if (job.name === PUSH_RECONCILE_JOB) {
      await this.reconciler.runOnce();

      return;
    }

    if (job.name === PUSH_RECEIPTS_JOB) {
      await this.checkReceipts(receiptsJobSchema.parse(job.data).tickets);

      return;
    }

    const { pushId } = sendJobSchema.parse(job.data);

    // Every failure counts as an attempt, so a push that can never be sent
    // ends as failed instead of retrying forever.
    try {
      await this.send(pushId);
    } catch (error) {
      await this.recordFailedAttempt(job, pushId);

      throw error;
    }
  }

  private async send(pushId: string) {
    const push = await this.pushes.findForSending(pushId);

    if (push?.status !== "pending") {
      return;
    }

    const content = notificationContentSchema.parse({
      kind: push.kind,
      payload: push.payload,
    });

    // Broker kinds are never pushed, and a driver without a phone has no token.
    const tokens = isDriverNotification(content)
      ? await this.tokens.tokensFor(push.recipientUserId)
      : [];

    if (!isDriverNotification(content) || tokens.length === 0) {
      await this.pushes.finish(pushId, "skipped", new Date());

      return;
    }

    const tickets = await this.expo.send(
      tokens.map(({ token }) => toMessage(token, content))
    );

    await this.handleTickets(
      { pushId, notificationId: push.notificationId },
      tokens,
      tickets
    );
  }

  /** Forgets dead tokens, schedules the receipt check, records the outcome. */
  private async handleTickets(
    { pushId, notificationId }: PushAttempt,
    tokens: Token[],
    tickets: ExpoPushTicket[]
  ) {
    const sentTickets: PushTicketRef[] = [];
    const deadTokenIds: string[] = [];
    let otherErrors = 0;

    for (const [index, ticket] of tickets.entries()) {
      const token = tokens[index];

      if (!token) {
        continue;
      }

      if (ticket.status === "ok") {
        sentTickets.push({ ticketId: ticket.id, pushTokenId: token.id });
      } else if (ticket.details?.error === "DeviceNotRegistered") {
        deadTokenIds.push(token.id);
      } else {
        otherErrors += 1;
      }
    }

    await this.tokens.removeUnregistered(deadTokenIds);

    if (sentTickets.length > 0) {
      await this.pushes.finish(pushId, "sent", new Date());
      await this.scheduleReceiptCheck(pushId, sentTickets);

      return;
    }

    if (otherErrors === 0) {
      // Every phone it was meant for has uninstalled the app.
      await this.pushes.finish(pushId, "skipped", new Date());

      return;
    }

    throw new PushRejectedError(notificationId);
  }

  /** A failed receipt check only delays forgetting a dead token. */
  private async scheduleReceiptCheck(pushId: string, tickets: PushTicketRef[]) {
    try {
      await this.queue.enqueueReceiptCheck(pushId, tickets);
    } catch (error) {
      this.logger.warn(
        `Could not schedule the receipt check for push ${pushId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  private async recordFailedAttempt(job: Job<unknown>, pushId: string) {
    const attempts = job.opts.attempts ?? PUSH_ATTEMPTS;

    if (job.attemptsMade + 1 >= attempts) {
      await this.pushes.finish(pushId, "failed", new Date());

      return;
    }

    await this.pushes.recordRetry(pushId, new Date());
  }

  private async checkReceipts(tickets: PushTicketRef[]) {
    const receipts = await this.expo.receipts(
      tickets.map(({ ticketId }) => ticketId)
    );

    const deadTokenIds = tickets
      .filter(({ ticketId }) => {
        const receipt = receipts[ticketId];

        return (
          receipt?.status === "error" &&
          receipt.details?.error === "DeviceNotRegistered"
        );
      })
      .map(({ pushTokenId }) => pushTokenId);

    await this.tokens.removeUnregistered(deadTokenIds);

    const otherErrors = tickets.filter(({ ticketId }) => {
      const receipt = receipts[ticketId];

      return (
        receipt?.status === "error" &&
        receipt.details?.error !== "DeviceNotRegistered"
      );
    }).length;

    if (otherErrors > 0) {
      this.logger.warn(`${otherErrors} push receipts reported an error`);
    }
  }
}

function toMessage(
  token: string,
  content: DriverNotificationContent
): ExpoPushMessage {
  const { title, body } = driverPushText(content);
  const { requestId } = content.payload;

  return {
    to: token,
    title,
    body,
    sound: "default",
    channelId: DRIVER_PUSH_CHANNEL_ID,
    // Grouped per load; a newer message about the same load replaces the last.
    threadId: requestId,
    collapseId: `${content.kind}:${requestId}`,
    data: { kind: content.kind, requestId },
  };
}
