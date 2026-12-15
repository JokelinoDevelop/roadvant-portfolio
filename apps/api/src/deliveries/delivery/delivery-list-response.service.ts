import { Injectable } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";

import type { Auth } from "@/auth/auth.config";
import { resolveMemberPermissions } from "@/auth/member-permissions";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { visibleCarrierPay } from "./carrier-pay";
import { allowedDeliveryActions } from "./delivery-action-permissions";
import { DeliveryQueriesService } from "./delivery-queries.service";
import type {
  DeliveryListQuery,
  DeliveryListResponseInput,
} from "./dto/delivery-list.dto";

/**
 * The list response with each row's allowed actions: the state-eligible
 * actions the member's role permits, and carrier pay only for members who may
 * read rates. One role lookup per page, mirroring the detail response.
 */
@Injectable()
export class DeliveryListResponseService {
  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly queries: DeliveryQueriesService
  ) {}

  async list(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    query: DeliveryListQuery,
    headers: Headers
  ): Promise<DeliveryListResponseInput> {
    const [can, page] = await Promise.all([
      resolveMemberPermissions(this.authService, organizationId, headers),
      this.queries.list(organizationId, viewerId, customerScope, query),
    ]);

    const canReadRates = can({ rate: ["read"] });

    return {
      ...page,
      data: page.data.map(({ eligibleActions, ...row }) => ({
        ...visibleCarrierPay(row, canReadRates),
        allowedActions: allowedDeliveryActions(eligibleActions, can),
      })),
    };
  }
}
