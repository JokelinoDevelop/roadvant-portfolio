import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";
import { DeliveryCheckInsService } from "@/deliveries/check-ins/delivery-check-ins.service";
import { CustomerNoticesService } from "@/deliveries/customer-notices/customer-notices.service";
import { TrackingWakeService } from "@/deliveries/tracking/wake/tracking-wake.service";

import { NotificationWriter } from "../notification-writer.service";
import type { BrokerNotificationEvent } from "../notification.schema";
import { attentionCandidateEvents } from "./attention-candidate-events";
import { AttentionCandidatesRepository } from "./attention-candidates.repository";
import type { AttentionCandidate } from "./attention-candidates.repository";

const SCAN_INTERVAL_MS = 60_000;

export const ATTENTION_SCAN_QUEUE = "attention-scan";

export const ATTENTION_SCAN_JOB = "scan";

const SCHEDULER_ID = "attention-scan-every-minute";

/** Candidates read per query; a scan pages through all of them. */
export const ATTENTION_SCAN_PAGE_SIZE = 200;

/**
 * Notifies organizations of time-based attention rules (running late,
 * location lost, request expired) every minute, asks the driver of a late or
 * silent load to check in when the check-in rules allow, emails the customer
 * about a new delay where the organization asked for that, ends check-ins
 * nobody answered, and first wakes the phones of quiet tracking sessions.
 * The scan is a job scheduler on its own queue, processed one at a time by
 * `AttentionScanProcessor`. Each occurrence's dedupe key makes repeated scans
 * and several workers safe: a condition that keeps holding notifies once.
 * Failures are logged, never thrown; the next scan retries.
 */
@Injectable()
export class AttentionNotifier implements OnApplicationBootstrap {
  private readonly logger = new Logger(AttentionNotifier.name);

  constructor(
    @InjectQueue(ATTENTION_SCAN_QUEUE) private readonly bullQueue: Queue,
    private readonly candidates: AttentionCandidatesRepository,
    private readonly notifications: NotificationWriter,
    private readonly checkIns: DeliveryCheckInsService,
    private readonly customerNotices: CustomerNoticesService,
    private readonly wakes: TrackingWakeService
  ) {}

  /** Registers the every-minute scan (worker processes only). */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: ATTENTION_SCAN_JOB,
        everyMs: SCAN_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule the attention scan",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /** One scan. */
  async runOnce() {
    const startedAt = Date.now();

    try {
      const now = new Date();
      await this.wakes.wakeQuietSessions(now);
      await this.checkIns.closeEnding(now);
      const scanned = await this.scanFrom(null, 0);

      this.logger.debug(
        `Attention scan checked ${scanned} deliveries in ${Date.now() - startedAt} ms`
      );
    } catch (error) {
      this.logger.error(
        "Attention notification scan failed",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /** Notify one page of candidates, then the next, until a page comes back short. */
  private async scanFrom(
    afterDeliveryId: string | null,
    scannedSoFar: number
  ): Promise<number> {
    const page = await this.candidates.findPage(
      afterDeliveryId,
      ATTENTION_SCAN_PAGE_SIZE
    );

    await this.notifyNew(page);
    await this.requestCheckIns(page);
    await this.sendDelayNotices(page);

    const scanned = scannedSoFar + page.length;
    const last = page.at(-1);

    return page.length < ATTENTION_SCAN_PAGE_SIZE || !last
      ? scanned
      : this.scanFrom(last.deliveryId, scanned);
  }

  /** Writes the page's occurrences nobody has been told about yet. */
  private async notifyNew(page: AttentionCandidate[]) {
    const nowMs = Date.now();

    const pending = page.flatMap((candidate) =>
      attentionCandidateEvents(candidate, nowMs).map((event) => ({
        organizationId: candidate.organizationId,
        event,
      }))
    );

    const notified = await this.candidates.findNotifiedDedupeKeys(
      pending.map(({ event }) => event.dedupeKey)
    );

    for (const { organizationId, event } of pending) {
      if (!notified.has(event.dedupeKey)) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One write at a time keeps the scan's database load small.
        await this.notifyOne(organizationId, event);
      }
    }
  }

  /**
   * Asks the driver of each late or silent load to check in; the check-in
   * rules decide whether it is allowed now (one at a time, at most hourly).
   */
  private async requestCheckIns(page: AttentionCandidate[]) {
    for (const candidate of page) {
      const trigger = checkInTriggerOf(candidate);

      if (trigger) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One delivery lock at a time keeps the scan's database load small.
        await this.checkIns.requestAutomatic(candidate.deliveryId, trigger);
      }
    }
  }

  /** Tells each newly late load's customer, where the organization asked for it. */
  private async sendDelayNotices(page: AttentionCandidate[]) {
    for (const candidate of page) {
      if (candidate.delayNoticeDue && candidate.nextStop?.id) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One mail at a time keeps the scan gentle on the mail server.
        await this.customerNotices.sendAutomatic(
          candidate.organizationId,
          candidate.deliveryId,
          candidate.nextStop.id
        );
      }
    }
  }

  /**
   * One occurrence; a failure is logged and the scan goes on, so one bad
   * delivery (deleted mid-scan, say) never holds back the others.
   */
  private async notifyOne(
    organizationId: string,
    event: BrokerNotificationEvent
  ) {
    try {
      await this.notifications.notifyOrganization(organizationId, event, null);
    } catch (error) {
      this.logger.error(
        `Could not write ${event.kind} for delivery ${event.deliveryId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}

/** A late load asks about the delay; a silent one about the lost location. */
function checkInTriggerOf(candidate: AttentionCandidate) {
  if (candidate.runningLate) {
    return "running_late" as const;
  }

  return candidate.noLocation ? ("no_location" as const) : null;
}
