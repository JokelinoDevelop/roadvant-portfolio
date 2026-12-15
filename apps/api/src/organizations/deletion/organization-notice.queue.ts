import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { OrganizationNoticeEmailProps } from "@roadvant/email";
import type { Queue } from "bullmq";

export const ORGANIZATION_NOTICE_QUEUE = "organization-notice";

const NOTIFY_MEMBER_JOB = "notify";

/** One deletion email to one member. */
export type OrganizationNotice = {
  to: string;
  subject: string;
  content: OrganizationNoticeEmailProps;
};

/**
 * Deletion emails to members, each retried on its own. A queue of their own,
 * so a slow SMTP server never holds up erasure and a long erasure never holds
 * up a cancellation notice.
 */
@Injectable()
export class OrganizationNoticeQueue {
  constructor(
    @InjectQueue(ORGANIZATION_NOTICE_QUEUE)
    private readonly bullQueue: Queue<OrganizationNotice>
  ) {}

  /** One retried job per recipient, so one bad inbox never blocks the rest. */
  async enqueue(notices: OrganizationNotice[]) {
    await this.bullQueue.addBulk(
      notices.map((notice) => ({
        name: NOTIFY_MEMBER_JOB,
        data: notice,
        opts: {
          attempts: 3,
          backoff: { type: "exponential", delay: 30_000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      }))
    );
  }
}
