import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";

import type { Auth } from "@/auth/auth.config";
import { resolveMemberPermissions } from "@/auth/member-permissions";

import { visibleCarrierPay } from "./carrier-pay";
import { DeliveriesService } from "./deliveries.service";
import { allowedDeliveryActions } from "./delivery-action-permissions";
import type { DeliveryDetailSnapshot } from "./delivery-detail.types";
import { DeliveryQueriesService } from "./delivery-queries.service";
import { DeliveryTransactionsService } from "./delivery-transactions.service";
import type { DeliveryDetailResponseInput } from "./dto/delivery-read.dto";

@Injectable()
export class DeliveryDetailResponseService {
  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly queries: DeliveryQueriesService,
    private readonly deliveryTransactions: DeliveryTransactionsService,
    private readonly deliveries: DeliveriesService
  ) {}

  /** Authorize response actions, then write and load detail in one transaction. */
  afterWrite(
    organizationId: string,
    headers: Headers,
    write: () => Promise<string>
  ): Promise<DeliveryDetailResponseInput> {
    return this.withAllowedActions(organizationId, headers, () =>
      this.writeAndLoadDetail(organizationId, write)
    );
  }

  /** Broker completion; retain lifecycle locks until the detail read succeeds. */
  complete(
    organizationId: string,
    deliveryId: string,
    actorId: string,
    headers: Headers
  ): Promise<DeliveryDetailResponseInput> {
    return this.writeLifecycleAndLoadDetail(
      organizationId,
      headers,
      deliveryId,
      () => this.deliveries.complete(organizationId, deliveryId, actorId)
    );
  }

  /** Broker cancellation; a failed detail read rolls back the lifecycle write. */
  cancel(
    organizationId: string,
    deliveryId: string,
    actorId: string,
    headers: Headers
  ): Promise<DeliveryDetailResponseInput> {
    return this.writeLifecycleAndLoadDetail(
      organizationId,
      headers,
      deliveryId,
      () => this.deliveries.cancel(organizationId, deliveryId, actorId)
    );
  }

  /** Resolve permissions before entering the retryable driver/delivery lock scope. */
  private writeLifecycleAndLoadDetail(
    organizationId: string,
    headers: Headers,
    deliveryId: string,
    write: () => Promise<string>
  ): Promise<DeliveryDetailResponseInput> {
    return this.withAllowedActions(organizationId, headers, () =>
      this.deliveryTransactions.withLockedDelivery(deliveryId, [], async () => {
        const updatedDeliveryId = await write();

        return this.queries.get(organizationId, updatedDeliveryId);
      })
    );
  }

  /**
   * Filter state-eligible actions by the member's permissions for detail reads
   * and writes; carrier pay is shown only to members who may read rates.
   */
  async withAllowedActions(
    organizationId: string,
    headers: Headers,
    loadDetail: () => Promise<DeliveryDetailSnapshot>
  ): Promise<DeliveryDetailResponseInput> {
    const can = await resolveMemberPermissions(
      this.authService,
      organizationId,
      headers
    );

    const { eligibleActions, ...deliveryDetail } = await loadDetail();

    return {
      ...visibleCarrierPay(deliveryDetail, can({ rate: ["read"] })),
      allowedActions: allowedDeliveryActions(eligibleActions, can),
    };
  }

  /** Start after the auth lookup; hold the delivery lock through the response read. */
  @Transactional()
  private async writeAndLoadDetail(
    organizationId: string,
    write: () => Promise<string>
  ): Promise<DeliveryDetailSnapshot> {
    const deliveryId = await write();

    return this.queries.get(organizationId, deliveryId);
  }
}
