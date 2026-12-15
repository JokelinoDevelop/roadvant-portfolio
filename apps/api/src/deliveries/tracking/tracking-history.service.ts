import { Injectable } from "@nestjs/common";

import { DeliveriesReadRepository } from "../delivery/deliveries-read.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { encodeTrackingPointsCursor } from "./dto/tracking-history.dto";
import type {
  TrackingPointsQuery,
  TrackingPointsResponseInput,
  TrackingSessionsResponseInput,
} from "./dto/tracking-history.dto";
import { TrackingHistoryRepository } from "./tracking-history.repository";
import { TrackingSessionNotFoundException } from "./tracking.exceptions";

/**
 * Broker reads of recorded delivery history. Callers have already proven
 * `delivery:read` in the active organization; every lookup is additionally
 * constrained to that organization and delivery, so a session id alone never
 * authorizes a read.
 */
@Injectable()
export class TrackingHistoryService {
  constructor(
    private readonly deliveriesReadRepository: DeliveriesReadRepository,
    private readonly historyRepository: TrackingHistoryRepository
  ) {}

  async listSessions(
    organizationId: string,
    deliveryId: string
  ): Promise<TrackingSessionsResponseInput> {
    await this.assertDeliveryVisible(organizationId, deliveryId);

    const sessions = await this.historyRepository.listSessions({
      organizationId,
      deliveryId,
    });

    return { data: sessions };
  }

  /**
   * One keyset page of points. A cursor continues one pass; points uploaded
   * later with earlier capture times appear only after restarting without a
   * cursor, which clients do on refresh.
   */
  async listPoints(
    organizationId: string,
    deliveryId: string,
    query: TrackingPointsQuery
  ): Promise<TrackingPointsResponseInput> {
    const scope = { organizationId, deliveryId };
    await this.assertDeliveryVisible(organizationId, deliveryId);

    if (
      query.sessionId &&
      !(await this.historyRepository.sessionExists(scope, query.sessionId))
    ) {
      throw new TrackingSessionNotFoundException();
    }

    // Read one extra row to learn whether another page exists.
    const rows = await this.historyRepository.listPoints({
      ...scope,
      sessionId: query.sessionId,
      cursor: query.cursor,
      limit: query.limit + 1,
    });

    const points = rows.slice(0, query.limit);
    const last = points.at(-1);

    return {
      data: points,
      nextCursor:
        rows.length > query.limit && last
          ? encodeTrackingPointsCursor({
              capturedAt: last.capturedAt.toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  private async assertDeliveryVisible(
    organizationId: string,
    deliveryId: string
  ) {
    const delivery = await this.deliveriesReadRepository.findById(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }
  }
}
