import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { OrganizationNoticeEmailProps } from "@roadvant/email";

import { ConfirmationCodeService } from "@/auth/confirmation-codes/confirmation-code.service";
import { ObjectStorage } from "@/core/storage/object-storage";
import { BrokerDriverRequestsService } from "@/deliveries/driver-requests/broker-driver-requests.service";
import { env } from "@/env";

import { exportsPrefix } from "../export/organization-export.service";
import {
  OrganizationDeletionAlreadyScheduledException,
  OrganizationDeletionNotScheduledException,
  OrganizationNameMismatchException,
  OrganizationRequestsNotWithdrawnException,
} from "./organization-deletion.exceptions";
import { OrganizationDeletionQueue } from "./organization-deletion.queue";
import { OrganizationDeletionRepository } from "./organization-deletion.repository";
import { OrganizationNoticeQueue } from "./organization-notice.queue";

/** How long a scheduled deletion can be cancelled. */
export const DELETION_GRACE_PERIOD_MS = 30 * 24 * 60 * 60_000;

/** Owners are reminded this long before the data is erased. */
export const DELETION_REMINDER_LEAD_MS = 3 * 24 * 60 * 60_000;

/** Tracking sessions (with their points) deleted per statement. */
const TRACKING_BATCH_SIZE = 200;

/** Every object storage prefix holding an organization's files. */
function storagePrefixes(organizationId: string) {
  return [
    `proof-of-delivery/${organizationId}/`,
    `delivery-documents/${organizationId}/`,
    exportsPrefix(organizationId),
  ];
}

const deletionDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

function formatDeletionDate(date: Date) {
  return `${deletionDateFormat.format(date)} (UTC)`;
}

type Actor = { id: string; email: string };

/**
 * Owner-scheduled organization deletion (README in this folder): locked at
 * once, erasable for 30 days, then erased in the background, files first.
 */
@Injectable()
export class OrganizationDeletionService {
  private readonly logger = new Logger(OrganizationDeletionService.name);

  constructor(
    private readonly deletion: OrganizationDeletionRepository,
    private readonly codes: ConfirmationCodeService,
    private readonly requests: BrokerDriverRequestsService,
    private readonly queue: OrganizationDeletionQueue,
    private readonly notices: OrganizationNoticeQueue,
    private readonly storage: ObjectStorage
  ) {}

  async getStatus(organizationId: string) {
    const organization = await this.requireOrganization(organizationId);

    return {
      deletionRequestedAt: organization.deletionRequestedAt,
      deletionScheduledFor: organization.deletionScheduledFor,
    };
  }

  /** Emails the owner the code that confirms scheduling the deletion. */
  async sendCode(organizationId: string, owner: Actor) {
    const organization = await this.requireOrganization(organizationId);

    if (organization.deletionRequestedAt) {
      throw new OrganizationDeletionAlreadyScheduledException();
    }

    await this.codes.send("organization-deletion", owner.email);
  }

  /**
   * Schedules the deletion 30 days out. Pending driver requests are withdrawn
   * first, each through its own locked command (which tells the driver), then
   * the organization is locked in one transaction that re-checks none is left.
   */
  async schedule(
    organizationId: string,
    owner: Actor,
    confirmation: { name: string; code: string }
  ) {
    const organization = await this.requireOrganization(organizationId);

    if (organization.deletionRequestedAt) {
      throw new OrganizationDeletionAlreadyScheduledException();
    }

    if (confirmation.name.trim() !== organization.name.trim()) {
      throw new OrganizationNameMismatchException();
    }

    await this.codes.consume(
      "organization-deletion",
      owner.email,
      confirmation.code
    );

    await this.withdrawPendingRequests(organizationId, owner.id);

    const now = new Date();
    const scheduledFor = new Date(now.getTime() + DELETION_GRACE_PERIOD_MS);

    await this.lockForDeletion(organizationId, now, scheduledFor);

    await this.tellMembers(organizationId, {
      subject: `${organization.name} is scheduled for deletion`,
      heading: `${organization.name} will be deleted`,
      paragraphs: [
        `An owner scheduled ${organization.name} for deletion on ${formatDeletionDate(scheduledFor)}. Until then the organization is read-only; owners can export its data or cancel the deletion in settings.`,
        "On that date all of its deliveries, customers, carriers, documents and proof of delivery are erased for good.",
      ],
    });

    return this.getStatus(organizationId);
  }

  /** Cancels a scheduled deletion before its date, unlocking the organization. */
  async cancel(organizationId: string) {
    const organization = await this.requireOrganization(organizationId);
    const cancelled = await this.deletion.cancel(organizationId, new Date());

    if (!cancelled) {
      throw new OrganizationDeletionNotScheduledException();
    }

    await this.tellMembers(organizationId, {
      subject: `${organization.name} will not be deleted`,
      heading: "Deletion cancelled",
      paragraphs: [
        `An owner cancelled the deletion of ${organization.name}. Everything is back to normal.`,
      ],
    });

    return this.getStatus(organizationId);
  }

  /**
   * A platform admin's deletion: due at once, erased by the background job
   * like any other (a request never erases a tenant inline).
   */
  async deleteNow(organizationId: string) {
    await this.requireOrganization(organizationId);

    const now = new Date();

    await this.deletion.schedule(organizationId, now, now);
    await this.queue.enqueueErasure(organizationId);
  }

  /** Queues erasure of every organization past its date; reminds upcoming ones. */
  async sweep(now: Date) {
    const dueIds = await this.deletion.findDueIds(now);

    await Promise.all(dueIds.map((id) => this.queue.enqueueErasure(id)));
    await this.remindUpcoming(now);
  }

  /**
   * Erases an organization due for deletion: its stored files first, then its
   * tracking history in batches, then the organization row, which cascades to
   * everything else it owns. Each step is idempotent, so a retry after any
   * failure picks up where the last attempt stopped.
   */
  async erase(organizationId: string) {
    const organization = await this.deletion.findOrganization(organizationId);

    if (
      !organization?.deletionScheduledFor ||
      organization.deletionScheduledFor.getTime() > Date.now()
    ) {
      return;
    }

    await this.deleteStoredFiles(organizationId);
    await this.deleteTrackingHistory(organizationId);

    if (await this.deleteOrganizationRow(organizationId)) {
      // A file finished uploading after the first pass (an export or a
      // proof photo already on its way) has no row left to find it by.
      await this.deleteStoredFiles(organizationId);
      this.logger.log(`Erased organization ${organizationId}`);
    }
  }

  private async deleteStoredFiles(organizationId: string) {
    for (const prefix of storagePrefixes(organizationId)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One prefix at a time.
      await this.storage.deleteMany(await this.storage.listKeys(prefix));
    }
  }

  private async requireOrganization(organizationId: string) {
    const organization = await this.deletion.findOrganization(organizationId);

    if (!organization) {
      throw new NotFoundException("Organization not found");
    }

    return organization;
  }

  private async withdrawPendingRequests(
    organizationId: string,
    actorId: string
  ) {
    const pending = await this.deletion.findPendingRequests(organizationId);

    for (const { requestId, deliveryId } of pending) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Each takes its delivery's locks in turn.
        await this.requests.revoke(
          organizationId,
          deliveryId,
          requestId,
          actorId
        );
      } catch (error) {
        // Survived on purpose: a request decided meanwhile is settled. The
        // check under the organization lock refuses if one is still open.
        this.logger.warn(
          `Withdrawing request ${requestId} for organization deletion failed`,
          error instanceof Error ? error.stack : undefined
        );
      }
    }
  }

  @Transactional()
  private async lockForDeletion(
    organizationId: string,
    requestedAt: Date,
    scheduledFor: Date
  ) {
    const locked = await this.deletion.lockOrganization(organizationId);

    if (locked?.deletionRequestedAt) {
      throw new OrganizationDeletionAlreadyScheduledException();
    }

    const stillPending =
      await this.deletion.findPendingRequests(organizationId);

    if (stillPending.length > 0) {
      throw new OrganizationRequestsNotWithdrawnException();
    }

    await this.deletion.schedule(organizationId, requestedAt, scheduledFor);
  }

  private async deleteTrackingHistory(organizationId: string): Promise<void> {
    const deleted = await this.deleteTrackingBatch(organizationId);

    if (deleted === TRACKING_BATCH_SIZE) {
      await this.deleteTrackingHistory(organizationId);
    }
  }

  /** One batch per transaction, so the lifted timeout covers only this delete. */
  @Transactional()
  private async deleteTrackingBatch(organizationId: string) {
    await this.deletion.allowLongErasureStatements();

    return this.deletion.deleteTrackingSessionsBatch(
      organizationId,
      TRACKING_BATCH_SIZE
    );
  }

  @Transactional()
  private async deleteOrganizationRow(organizationId: string) {
    if (!(await this.deletion.lockIfDue(organizationId, new Date()))) {
      return false;
    }

    await this.deletion.allowLongErasureStatements();

    await this.deletion.deleteRowsBlockingCascade(organizationId);

    return this.deletion.deleteOrganization(organizationId);
  }

  /** Reminds owners once, three days before; claimed so it is sent once. */
  private async remindUpcoming(now: Date) {
    const upcoming = await this.deletion.claimReminders(
      now,
      new Date(now.getTime() + DELETION_REMINDER_LEAD_MS)
    );

    for (const organization of upcoming) {
      if (!organization.deletionScheduledFor) {
        continue;
      }

      // oxlint-disable-next-line eslint/no-await-in-loop -- Few organizations at a time.
      await this.tellMembers(
        organization.id,
        {
          subject: `${organization.name} will be deleted in 3 days`,
          heading: `${organization.name} will be deleted in 3 days`,
          paragraphs: [
            `${organization.name} is scheduled for deletion on ${formatDeletionDate(organization.deletionScheduledFor)}. Export its data before then if you need it, or cancel the deletion in settings.`,
          ],
        },
        "owner"
      );
    }
  }

  /** Queues an email to members (or only the owner); each one is retried. */
  private async tellMembers(
    organizationId: string,
    notice: { subject: string } & OrganizationNoticeEmailProps,
    only?: "owner"
  ) {
    const contacts = await this.deletion.findMemberContacts(organizationId);
    const { subject, ...content } = notice;

    const settingsUrl = new URL(
      "/settings?section=organization",
      env.WEB_APP_URL
    ).toString();

    try {
      await this.notices.enqueue(
        contacts
          .filter(({ role }) => !only || role === only)
          .map(({ email }) => ({
            to: email,
            subject,
            content: {
              ...content,
              action: { label: "Open settings", url: settingsUrl },
            },
          }))
      );
    } catch (error) {
      // Survived on purpose: the schedule stands and settings show it.
      this.logger.warn(
        `Deletion emails for organization ${organizationId} were not queued`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
