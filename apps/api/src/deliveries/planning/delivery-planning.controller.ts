import { Controller, Get, HttpStatus, Query, Req } from "@nestjs/common";
import { AuthService, Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import type { AppSession, Auth } from "@/auth/auth.config";
import { resolveMemberPermissions } from "@/auth/member-permissions";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { AddressSearchService } from "./address-search.service";
import { DeliveryPlanningService } from "./delivery-planning.service";
import {
  AddressSearchQueryDto,
  AddressSearchResponseDto,
} from "./dto/address-search.dto";
import type { AddressSearchResponseInput } from "./dto/address-search.dto";
import {
  LaneHistoryQueryDto,
  LaneHistoryResponseDto,
} from "./dto/lane-history.dto";
import type { LaneHistoryResponseInput } from "./dto/lane-history.dto";
import { NextLoadNumberResponseDto } from "./dto/next-load-number.dto";
import type { NextLoadNumberResponseInput } from "./dto/next-load-number.dto";
import { RecentCustomersResponseDto } from "./dto/recent-customers.dto";
import type { RecentCustomersResponseInput } from "./dto/recent-customers.dto";
import {
  RecentLanesQueryDto,
  RecentLanesResponseDto,
} from "./dto/recent-lanes.dto";
import type { RecentLanesResponseInput } from "./dto/recent-lanes.dto";
import {
  RouteEstimateQueryDto,
  RouteEstimateResponseDto,
} from "./dto/route-estimate.dto";
import type { RouteEstimateResponseInput } from "./dto/route-estimate.dto";
import { RouteEstimateService } from "./route-estimate.service";

/**
 * Reads that help compose a delivery before it exists: a load number, an
 * address for a stop, the legs' miles and drive time, and the lane's recent
 * rates. They suggest and never write.
 */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("deliveries/planning")
export class DeliveryPlanningController {
  constructor(
    private readonly planning: DeliveryPlanningService,
    private readonly addressSearch: AddressSearchService,
    private readonly routeEstimate: RouteEstimateService,
    private readonly authService: AuthService<Auth>
  ) {}

  @ZodResponse({
    description: "The next free load number in the organization's sequence",
    status: HttpStatus.OK,
    type: NextLoadNumberResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["create"] })
  // Load numbers are unique across the organization, so the sequence reads
  // every load; only the suggested number is returned.
  @WithCustomerScope()
  @Get("next-load-number")
  nextLoadNumber(
    @Session() session: AppSession
  ): Promise<NextLoadNumberResponseInput> {
    return this.planning.suggestLoadNumber(
      requireActiveOrganizationId(session)
    );
  }

  @ZodResponse({
    description:
      "Addresses matching free text, with their time zone, for a stop being planned",
    status: HttpStatus.OK,
    type: AddressSearchResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["update"] })
  // Reads no customer or delivery; declared like every route under deliveries.
  @WithCustomerScope()
  @Get("address-search")
  searchAddresses(
    @Query() query: AddressSearchQueryDto
  ): Promise<AddressSearchResponseInput> {
    return this.addressSearch.search(query.query);
  }

  @ZodResponse({
    description:
      "Distance and drive time for each leg between stops, routed or estimated",
    status: HttpStatus.OK,
    type: RouteEstimateResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  // Reads no customer or delivery; declared like every route under deliveries.
  @WithCustomerScope()
  @Get("route-estimate")
  estimateRoute(
    @Query() query: RouteEstimateQueryDto
  ): Promise<RouteEstimateResponseInput> {
    return this.routeEstimate.estimate(query);
  }

  @ZodResponse({
    description:
      "The customer's recent rates on a lane and the roster drivers who ran it",
    status: HttpStatus.OK,
    type: LaneHistoryResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"], rate: ["read"] })
  @WithCustomerScope()
  @Get("lane-history")
  laneHistory(
    @Query() query: LaneHistoryQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<LaneHistoryResponseInput> {
    return this.planning.laneHistory(
      requireActiveOrganizationId(session),
      scope,
      query
    );
  }

  @ZodResponse({
    description: "The customer's most used lanes, to start a new load from one",
    status: HttpStatus.OK,
    type: RecentLanesResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["create"] })
  @WithCustomerScope()
  @Get("recent-lanes")
  async recentLanes(
    @Query() query: RecentLanesQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<RecentLanesResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    const can = await resolveMemberPermissions(
      this.authService,
      organizationId,
      fromNodeHeaders(request.headers)
    );

    return this.planning.recentLanes(
      organizationId,
      scope,
      query.customerId,
      can({ rate: ["read"] })
    );
  }

  @ZodResponse({
    description: "The customers loads were booked for most recently",
    status: HttpStatus.OK,
    type: RecentCustomersResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["create"] })
  @WithCustomerScope()
  @Get("recent-customers")
  recentCustomers(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RecentCustomersResponseInput> {
    return this.planning.recentCustomers(
      requireActiveOrganizationId(session),
      scope
    );
  }
}
