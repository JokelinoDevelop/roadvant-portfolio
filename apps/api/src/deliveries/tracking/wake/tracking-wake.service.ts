import { Injectable, Logger } from "@nestjs/common";

import { env } from "@/env";
import { TrackingWakeQueue } from "@/notifications/push/tracking-wake.queue";

import { TrackingWakeRepository } from "./tracking-wake.repository";
import { TRACKING_WAKE_THRESHOLDS } from "./tracking-wake.thresholds";

/** Sessions woken per scan; the rest wait for the next one. */
const WAKE_BATCH_SIZE = 100;

/**
 * Wakes the phones of quiet tracking sessions with a silent push, the first
 * step before a lost location asks the driver to check in: quiet for 8
 * minutes, the phone is woken (at most every 15 minutes per session); still
 * quiet at 15 minutes, `no_location` holds and the check-in follows. With
 * pushes switched off nothing is woken and the check-in comes on its own.
 * Each wake is claimed on the session first, so several API instances send
 * one. Never throws: the attention scan calls it every minute.
 */
@Injectable()
export class TrackingWakeService {
  private readonly logger = new Logger(TrackingWakeService.name);

  constructor(
    private readonly sessions: TrackingWakeRepository,
    private readonly queue: TrackingWakeQueue
  ) {}

  async wakeQuietSessions(now: Date) {
    if (!env.PUSH_NOTIFICATIONS_ENABLED) {
      return;
    }

    const wokenBefore = new Date(
      now.getTime() - TRACKING_WAKE_THRESHOLDS.wakeIntervalMs
    );

    try {
      const quiet = await this.sessions.findQuiet({
        quietSince: new Date(
          now.getTime() - TRACKING_WAKE_THRESHOLDS.wakeAfterQuietMs
        ),
        wokenBefore,
        limit: WAKE_BATCH_SIZE,
      });

      for (const session of quiet) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Claims go one at a time; the batch is small.
        await this.wake(session, now, wokenBefore);
      }
    } catch (error) {
      this.logger.error(
        "Could not wake quiet tracking sessions",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  private async wake(
    session: { id: string; driverId: string },
    now: Date,
    wokenBefore: Date
  ) {
    if (!(await this.sessions.claimWake(session.id, now, wokenBefore))) {
      return;
    }

    try {
      await this.queue.enqueue(session.id, session.driverId);
    } catch (error) {
      // The claim stands: this session waits for the next wake interval, and
      // the check-in after a lost location still comes on time.
      this.logger.warn(
        `Could not queue the wake for tracking session ${session.id}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
