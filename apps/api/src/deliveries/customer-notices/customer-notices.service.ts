import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger } from "@nestjs/common";
import { sendCustomerDelayMail } from "@roadvant/email";

import { stopLabelFor } from "../activity/activity-event";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryStatus } from "../delivery.enums";
import { minutesFromWindow } from "../delivery/delivery-eta";
import { DeliveryQueriesService } from "../delivery/delivery-queries.service";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { TrackingLinksService } from "../tracking-links/tracking-links.service";
import {
  formatNoticeEta,
  formatNoticeWindow,
  noticeStopPlace,
} from "./customer-notice-format";
import {
  CustomerNoticeEtaOutOfRangeException,
  CustomerNoticeNoEtaException,
  CustomerNoticeNotActiveException,
  CustomerNoticeNotSentException,
  CustomerNoticeTooSoonException,
} from "./customer-notices.exceptions";
import { CustomerNoticesRepository } from "./customer-notices.repository";
import { MAX_CUSTOMER_NOTICE_RECIPIENTS } from "./dto/send-customer-notice.dto";
import type { SendCustomerNotice } from "./dto/send-customer-notice.dto";

/** A second notice inside this window is refused as a likely repeat. */
export const CUSTOMER_NOTICE_MIN_INTERVAL_MS = 5 * 60_000;

/** A typed estimate further out than this is a mistake, not a delay. */
const TYPED_ETA_MAX_AHEAD_MS = 14 * 24 * 60 * 60_000;

/** An automatic notice every mail server refused is tried again after this. */
const AUTOMATIC_RETRY_AFTER_MS = 60 * 60_000;

type NoticeStop = {
  id: string;
  position: number;
  type: "pickup" | "dropoff";
  locationName: string | null;
  city: string | null;
  region: string | null;
  timeZone: string;
  appointmentStart: string | Date | null;
  appointmentEnd: string | Date | null;
};

type NoticeSender = {
  organizationName: string;
  customerReference: string | null;
};

type NoticeMail = {
  deliveryId: string;
  stop: NoticeStop;
  etaAt: Date;
  message: string | null;
  sender: NoticeSender;
};

/**
 * Emails the customer's contacts that an active load will reach its next
 * stop late, with the arrival estimate: the live one, or the dispatcher's own
 * when the truck is not reporting. A dispatcher sends it, optionally with a
 * tracking link made for each recipient; with the organization's switch on,
 * the attention scan sends it once per stop to the contacts whose role fits
 * the stop. Mail goes out before anything is recorded, one recipient at a
 * time, so the record lists only the addresses the server accepted; a send
 * nobody accepted records nothing.
 */
@Injectable()
export class CustomerNoticesService {
  private readonly logger = new Logger(CustomerNoticesService.name);

  /** When an automatic notice was last refused by every mail server, by delivery and stop. */
  private readonly refusedAutomatic = new Map<string, number>();

  constructor(
    private readonly notices: CustomerNoticesRepository,
    private readonly deliveries: DeliveryQueriesService,
    private readonly trackingLinks: TrackingLinksService,
    private readonly activity: ActivityWriterRepository
  ) {}

  async send(
    organizationId: string,
    deliveryId: string,
    actorId: string,
    input: SendCustomerNotice
  ) {
    const delivery = await this.deliveries.get(organizationId, deliveryId);

    if (delivery.status !== DeliveryStatus.Active) {
      throw new CustomerNoticeNotActiveException();
    }

    const stop = delivery.nextStop;

    const etaAt = delivery.eta
      ? new Date(delivery.eta.at)
      : typedEta(input.etaAt);

    if (!(stop && etaAt)) {
      throw new CustomerNoticeNoEtaException();
    }

    const lastSentAt = await this.notices.findLatestSentAt(deliveryId);

    if (
      lastSentAt &&
      Date.now() - lastSentAt.getTime() < CUSTOMER_NOTICE_MIN_INTERVAL_MS
    ) {
      throw new CustomerNoticeTooSoonException();
    }

    const sender = await this.notices.findSender(organizationId, deliveryId);

    if (!sender) {
      throw new DeliveryNotFoundException();
    }

    const mail: NoticeMail = {
      deliveryId,
      stop,
      etaAt,
      message: input.message ?? null,
      sender,
    };

    const accepted: string[] = [];
    const failed: string[] = [];

    for (const email of input.recipients) {
      // Sequential on purpose: each recipient gets their own link and mail.
      // oxlint-disable-next-line no-await-in-loop -- one SMTP send at a time
      const sent = await this.mailWithOwnLink(
        mail,
        { organizationId, actorId, includeLink: input.includeTrackingLink },
        email
      );

      (sent ? accepted : failed).push(email);
    }

    if (accepted.length === 0) {
      throw new CustomerNoticeNotSentException();
    }

    const notice = await this.record({
      organizationId,
      deliveryId,
      actorId,
      stop,
      etaAt,
      recipients: accepted,
      message: mail.message,
      includedTrackingLink: input.includeTrackingLink,
    });

    return {
      notice: {
        id: notice.id,
        sentAt: notice.sentAt,
        stopId: stop.id,
        etaAt,
        recipients: accepted,
      },
      failedRecipients: failed,
    };
  }

  /**
   * The attention scan's notice for a load newly projected late at `stopId`,
   * in an organization that switched automatic delay emails on. Sent once per
   * stop, to the customer's contacts for that kind of stop; without such a
   * contact nothing is sent. Never throws: the scan goes on.
   */
  async sendAutomatic(
    organizationId: string,
    deliveryId: string,
    stopId: string
  ) {
    try {
      await this.sendAutomaticOnce(organizationId, deliveryId, stopId);
    } catch (error) {
      this.logger.error(
        `Could not send an automatic delay notice for delivery ${deliveryId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  private async sendAutomaticOnce(
    organizationId: string,
    deliveryId: string,
    stopId: string
  ) {
    const attempt = `${deliveryId}:${stopId}`;
    const refusedAt = this.refusedAutomatic.get(attempt);

    if (refusedAt && Date.now() - refusedAt < AUTOMATIC_RETRY_AFTER_MS) {
      return;
    }

    const delivery = await this.deliveries.get(organizationId, deliveryId);
    const stop = delivery.nextStop;

    if (
      delivery.status !== DeliveryStatus.Active ||
      !delivery.eta ||
      stop?.id !== stopId ||
      (await this.notices.hasNoticeForStop(deliveryId, stopId))
    ) {
      return;
    }

    const recipients = await this.notices.findContactEmails(
      organizationId,
      delivery.customer.id,
      stop.type === "pickup" ? "shipping" : "receiving",
      MAX_CUSTOMER_NOTICE_RECIPIENTS
    );

    const sender = await this.notices.findSender(organizationId, deliveryId);

    if (recipients.length === 0 || !sender) {
      return;
    }

    // Nobody is signed in to make each contact a link of their own, so the
    // mail carries the load's newest link, when it has one to hand out.
    const links = await this.trackingLinks.list(organizationId, deliveryId);

    const trackingUrl =
      links.findLast((link) => link.url !== null)?.url ?? null;

    const etaAt = new Date(delivery.eta.at);

    const mail: NoticeMail = {
      deliveryId,
      stop,
      etaAt,
      message: null,
      sender,
    };

    const accepted: string[] = [];

    for (const email of recipients) {
      // oxlint-disable-next-line no-await-in-loop -- one SMTP send at a time
      if (await this.mail(mail, email, trackingUrl)) {
        accepted.push(email);
      }
    }

    if (accepted.length === 0) {
      this.refusedAutomatic.set(attempt, Date.now());

      return;
    }

    this.refusedAutomatic.delete(attempt);

    await this.record({
      organizationId,
      deliveryId,
      actorId: null,
      stop,
      etaAt,
      recipients: accepted,
      message: null,
      includedTrackingLink: trackingUrl !== null,
    });
  }

  /** Makes the recipient's link if asked, then mails them; false when refused. */
  private async mailWithOwnLink(
    mail: NoticeMail,
    {
      organizationId,
      actorId,
      includeLink,
    }: { organizationId: string; actorId: string; includeLink: boolean },
    email: string
  ) {
    const link = includeLink
      ? await this.trackingLinks.create(
          organizationId,
          mail.deliveryId,
          actorId,
          { label: "Delay notice" }
        )
      : null;

    if (!(await this.mail(mail, email, link?.url ?? null))) {
      return false;
    }

    if (link) {
      await this.trackingLinks.recordEmailed(
        mail.deliveryId,
        link.link,
        email,
        actorId
      );
    }

    return true;
  }

  /** One recipient's mail; false when their server refused it. */
  private async mail(
    { deliveryId, stop, etaAt, message, sender }: NoticeMail,
    email: string,
    trackingUrl: string | null
  ) {
    try {
      await sendCustomerDelayMail(email, {
        organizationName: sender.organizationName,
        reference: sender.customerReference,
        stopPlace: noticeStopPlace(stop),
        stopKind: stop.type === "pickup" ? "Pickup" : "Drop-off",
        etaText: formatNoticeEta(etaAt, stop.timeZone),
        windowText: formatNoticeWindow(
          toDate(stop.appointmentStart),
          toDate(stop.appointmentEnd),
          stop.timeZone
        ),
        message,
        trackingUrl,
      });
    } catch {
      // Never log the error object: nodemailer errors can echo the address.
      this.logger.warn(`A delay notice for delivery ${deliveryId} was refused`);

      return false;
    }

    return true;
  }

  @Transactional()
  private async record(notice: {
    organizationId: string;
    deliveryId: string;
    /** Null for a notice the scan sent. */
    actorId: string | null;
    stop: NoticeStop;
    etaAt: Date;
    recipients: string[];
    message: string | null;
    includedTrackingLink: boolean;
  }) {
    const stopLabel = stopLabelFor(notice.stop);

    const minutesAfterWindow = minutesFromWindow(notice.etaAt, {
      appointmentStart: toDate(notice.stop.appointmentStart),
      appointmentEnd: toDate(notice.stop.appointmentEnd),
    });

    const created = await this.notices.insert({
      organizationId: notice.organizationId,
      deliveryId: notice.deliveryId,
      stopId: notice.stop.id,
      stopLabel,
      etaAt: notice.etaAt,
      minutesAfterWindow,
      recipients: notice.recipients,
      message: notice.message,
      includedTrackingLink: notice.includedTrackingLink,
      sentBy: notice.actorId,
    });

    await this.activity.append({
      id: `customer-notice:${created.id}`,
      deliveryId: notice.deliveryId,
      occurredAt: created.sentAt,
      actorId: notice.actorId,
      details: {
        kind: "customer_notice",
        noticeId: created.id,
        stopId: notice.stop.id,
        stopLabel,
        etaAt: notice.etaAt.toISOString(),
        minutesAfterWindow,
        recipients: notice.recipients,
      },
    });

    return created;
  }
}

/** The dispatcher's estimate, when they gave one the customer can plan around. */
function typedEta(value: string | undefined) {
  if (value === undefined) {
    return null;
  }

  const etaAt = new Date(value);
  const aheadMs = etaAt.getTime() - Date.now();

  if (aheadMs <= 0 || aheadMs > TYPED_ETA_MAX_AHEAD_MS) {
    throw new CustomerNoticeEtaOutOfRangeException();
  }

  return etaAt;
}

function toDate(value: string | Date | null) {
  if (value === null) {
    return null;
  }

  return value instanceof Date ? value : new Date(value);
}
