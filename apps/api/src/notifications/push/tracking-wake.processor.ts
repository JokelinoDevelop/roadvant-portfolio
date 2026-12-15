import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import type { ExpoPushMessage } from "expo-server-sdk";
import { z } from "zod";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { DriverPushTokensService } from "@/driver/push/driver-push-tokens.service";

import { ExpoPushClient } from "./expo-push.client";
import { TRACKING_WAKE_QUEUE } from "./tracking-wake.queue";

const wakeJobSchema = z.object({
  sessionId: z.uuid(),
  driverId: z.uuid(),
});

/**
 * A data-only push that wakes the driver app in the background to restore
 * location collection and upload what it holds. No title, body or sound:
 * it is not a notification row and never shows to the driver.
 */
export function trackingWakeMessage(
  token: string,
  sessionId: string
): ExpoPushMessage {
  return {
    to: token,
    data: { kind: "tracking_wake", sessionId },
    // iOS: deliver to the app in the background without showing anything.
    _contentAvailable: true,
    // Android: a data message only wakes the app promptly at high priority.
    priority: "high",
  };
}

/**
 * Sends a quiet session's wake to every live token of its driver. Tokens of
 * uninstalled apps are forgotten; other failures are logged once and left
 * to the next scan. Logs carry ids only.
 */
// 10: best-effort silent pushes, one Expo call each; a scan queues many.
@Processor(TRACKING_WAKE_QUEUE, { concurrency: 10 })
@Injectable()
export class TrackingWakeProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(TrackingWakeProcessor.name);

  constructor(
    private readonly tokens: DriverPushTokensService,
    private readonly expo: ExpoPushClient
  ) {
    super();
  }

  async process(job: Job<unknown>) {
    const { sessionId, driverId } = wakeJobSchema.parse(job.data);
    const tokens = await this.tokens.tokensFor(driverId);

    if (tokens.length === 0) {
      return;
    }

    const tickets = await this.expo.send(
      tokens.map(({ token }) => trackingWakeMessage(token, sessionId))
    );

    const deadTokenIds = tickets.flatMap((ticket, index) => {
      const token = tokens[index];

      return token &&
        ticket.status === "error" &&
        ticket.details?.error === "DeviceNotRegistered"
        ? [token.id]
        : [];
    });

    await this.tokens.removeUnregistered(deadTokenIds);

    const failed = tickets.filter(
      (ticket) =>
        ticket.status === "error" &&
        ticket.details?.error !== "DeviceNotRegistered"
    ).length;

    if (failed > 0) {
      this.logger.warn(
        `Expo refused ${failed} wake pushes for tracking session ${sessionId}`
      );
    }
  }
}
