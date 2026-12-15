import { randomUUID } from "node:crypto";

import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger } from "@nestjs/common";
import { sendTrackingLinkMail } from "@roadvant/email";

import { env } from "@/env";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import type {
  CreatedTrackingLink,
  TrackingLinkSummary,
} from "./dto/tracking-link.dto";
import { trackingLinkActivityId } from "./tracking-link-activity";
import { isWithinTrackingLinkWindow } from "./tracking-link-expiry";
import {
  deriveTrackingLinkToken,
  hashTrackingLinkToken,
} from "./tracking-link-token";
import {
  TrackingLinkNotFoundException,
  TrackingLinkWindowClosedException,
} from "./tracking-links.exceptions";
import { TrackingLinksRepository } from "./tracking-links.repository";

type CreateTrackingLinkInput = { label?: string; email?: string };

/** Broker-side management of a delivery's public tracking links. */
@Injectable()
export class TrackingLinksService {
  private readonly logger = new Logger(TrackingLinksService.name);

  constructor(
    private readonly links: TrackingLinksRepository,
    private readonly activity: ActivityWriterRepository
  ) {}

  /**
   * Creates a link and returns its URL. The token is derived from the link's
   * id, so `list` can hand the URL back later. Emailing happens after the link
   * is committed, outside the transaction, so an SMTP failure never loses the
   * link; it is reported as `failed` instead.
   */
  async create(
    organizationId: string,
    deliveryId: string,
    actorId: string,
    input: CreateTrackingLinkInput
  ): Promise<CreatedTrackingLink> {
    const id = randomUUID();
    const token = linkToken(id);
    const url = linkUrl(token);

    const created = await this.createLink(organizationId, deliveryId, actorId, {
      id,
      label: input.label ?? null,
      tokenHash: hashTrackingLinkToken(token),
    });

    const { delivery } = created;
    const link = { ...created.link, url };

    const emailStatus = input.email
      ? await this.emailLink(
          deliveryId,
          input.email,
          url,
          link,
          delivery,
          actorId
        )
      : "not_requested";

    return { link, url, emailStatus };
  }

  /** Links that still work: not revoked, and within the delivery's window. */
  async list(
    organizationId: string,
    deliveryId: string
  ): Promise<TrackingLinkSummary[]> {
    const delivery = await this.links.findDeliveryToShare(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (!isWithinTrackingLinkWindow(delivery, new Date())) {
      return [];
    }

    const links = await this.links.listUnrevoked(organizationId, deliveryId);

    return links.map(({ tokenHash, ...link }) => {
      const token = linkToken(link.id);

      return {
        ...link,
        // Links made with a random token, before URLs were derived, have none.
        url: hashTrackingLinkToken(token) === tokenHash ? linkUrl(token) : null,
      };
    });
  }

  /** Revokes a link immediately. Revoking twice is a no-op. */
  @Transactional()
  async revoke(
    organizationId: string,
    deliveryId: string,
    linkId: string,
    actorId: string
  ) {
    const revoked = await this.links.revoke(organizationId, deliveryId, linkId);

    if (revoked === null) {
      throw new TrackingLinkNotFoundException();
    }

    if (revoked === "already-revoked") {
      return;
    }

    await this.activity.append({
      id: trackingLinkActivityId(linkId, "revoked"),
      deliveryId,
      occurredAt: new Date(),
      actorId,
      details: {
        kind: "tracking_link",
        linkId,
        label: revoked.label,
        email: null,
        action: "revoked",
      },
    });
  }

  @Transactional()
  private async createLink(
    organizationId: string,
    deliveryId: string,
    actorId: string,
    {
      id,
      label,
      tokenHash,
    }: { id: string; label: string | null; tokenHash: string }
  ) {
    const delivery = await this.links.findDeliveryToShare(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const now = new Date();

    if (!isWithinTrackingLinkWindow(delivery, now)) {
      throw new TrackingLinkWindowClosedException();
    }

    const link = await this.links.insert({
      id,
      organizationId,
      deliveryId,
      label,
      tokenHash,
      createdBy: actorId,
    });

    await this.activity.append({
      id: trackingLinkActivityId(link.id, "created"),
      deliveryId,
      occurredAt: now,
      actorId,
      details: {
        kind: "tracking_link",
        linkId: link.id,
        label,
        email: null,
        action: "created",
      },
    });

    return { link, delivery };
  }

  private async emailLink(
    deliveryId: string,
    email: string,
    url: string,
    link: Pick<TrackingLinkSummary, "id" | "label">,
    delivery: { customerReference: string | null; organizationName: string },
    actorId: string
  ) {
    try {
      await sendTrackingLinkMail(email, {
        organizationName: delivery.organizationName,
        reference: delivery.customerReference,
        trackingUrl: url,
      });
    } catch {
      // Never log the error object: nodemailer errors can echo the message.
      this.logger.warn(`Tracking link ${link.id} email was not sent`);

      return "failed" as const;
    }

    await this.recordEmailed(deliveryId, link, email, actorId);

    return "sent" as const;
  }

  /**
   * Records that a link went out by email (as the approach email's recipient,
   * and in the activity). Also used by delay notices, which carry a link in
   * their own mail. The mail is already out, so an audit failure is logged
   * rather than thrown.
   */
  async recordEmailed(
    deliveryId: string,
    link: Pick<TrackingLinkSummary, "id" | "label">,
    email: string,
    actorId: string
  ) {
    try {
      await this.links.recordRecipient(link.id, email);

      await this.activity.append({
        id: trackingLinkActivityId(link.id, "emailed"),
        deliveryId,
        occurredAt: new Date(),
        actorId,
        details: {
          kind: "tracking_link",
          linkId: link.id,
          label: link.label,
          email,
          action: "emailed",
        },
      });
    } catch (error) {
      this.logger.error(
        `Tracking link ${link.id} was emailed but its activity was not saved`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}

function linkToken(linkId: string) {
  return deriveTrackingLinkToken(linkId, env.BETTER_AUTH_SECRET);
}

function linkUrl(token: string) {
  return new URL(`/t/${token}`, env.WEB_APP_URL).toString();
}
