import { Injectable, Logger } from "@nestjs/common";

import type { PublicTrackingResponse } from "./dto/public-tracking.dto";
import { toPublicTracking } from "./public-tracking.mapper";
import { PublicTrackingRepository } from "./public-tracking.repository";
import { isWithinTrackingLinkWindow } from "./tracking-link-expiry";
import {
  hashTrackingLinkToken,
  isWellFormedTrackingLinkToken,
} from "./tracking-link-token";
import { PublicTrackingLinkNotFoundException } from "./tracking-links.exceptions";
import { TrackingLinksRepository } from "./tracking-links.repository";

/** Resolves a share token to the allow-listed public view of its delivery. */
@Injectable()
export class PublicTrackingService {
  private readonly logger = new Logger(PublicTrackingService.name);

  constructor(
    private readonly links: TrackingLinksRepository,
    private readonly publicTracking: PublicTrackingRepository
  ) {}

  /**
   * Malformed, unknown, revoked and expired tokens all throw the same
   * exception, so a response never says which of them it was.
   */
  async get(token: string): Promise<PublicTrackingResponse> {
    if (!isWellFormedTrackingLinkToken(token)) {
      throw new PublicTrackingLinkNotFoundException();
    }

    const now = new Date();

    const link = await this.links.findActiveByTokenHash(
      hashTrackingLinkToken(token)
    );

    if (!link || !isWithinTrackingLinkWindow(link, now)) {
      throw new PublicTrackingLinkNotFoundException();
    }

    const [snapshot] = await Promise.all([
      this.publicTracking.load(link.deliveryId),
      this.recordView(link.linkId, now),
    ]);

    if (!snapshot) {
      throw new PublicTrackingLinkNotFoundException();
    }

    return toPublicTracking(snapshot, now);
  }

  /** View statistics are best effort and must never fail the page. */
  private async recordView(linkId: string, now: Date) {
    try {
      await this.links.recordView(linkId, now);
    } catch (error) {
      this.logger.warn(
        `Could not record a view for tracking link ${linkId}`,
        error instanceof Error ? error.message : undefined
      );
    }
  }
}
