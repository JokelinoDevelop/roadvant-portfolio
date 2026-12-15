import { Processor } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { sendOrganizationNoticeMail } from "@roadvant/email";
import type { Job } from "bullmq";
import { z } from "zod";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import { ORGANIZATION_NOTICE_QUEUE } from "./organization-notice.queue";
import type { OrganizationNotice } from "./organization-notice.queue";

const noticeJobSchema = z.object({
  to: z.email(),
  subject: z.string(),
  content: z.object({
    heading: z.string(),
    paragraphs: z.array(z.string()),
    action: z.object({ label: z.string(), url: z.url() }).optional(),
  }),
});

/** Sends one queued deletion notice; a thrown error retries it. */
@Processor(ORGANIZATION_NOTICE_QUEUE, { concurrency: 5 })
@Injectable()
export class OrganizationNoticeProcessor extends LoggedWorkerHost {
  async process(job: Job<OrganizationNotice>) {
    const notice = noticeJobSchema.parse(job.data);

    try {
      await sendOrganizationNoticeMail(
        notice.to,
        notice.subject,
        notice.content
      );
    } catch {
      // BullMQ persists thrown messages; keep the address out of them.
      throw new Error("Organization notice email delivery failed");
    }
  }
}
