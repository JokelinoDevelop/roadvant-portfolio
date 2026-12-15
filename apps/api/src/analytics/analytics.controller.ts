import { Controller, Get, HttpStatus, Query, Req } from "@nestjs/common";
import { AuthService, Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import type { AppSession, Auth } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { AnalyticsService } from "./analytics.service";
import { AnalyticsQueryDto } from "./dto/analytics-query.dto";
import { AnalyticsResponseDto } from "./dto/analytics-response.dto";
import type { AnalyticsResponseInput } from "./dto/analytics-response.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ delivery: ["read"] })
@WithCustomerScope()
@Controller("analytics")
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly authService: AuthService<Auth>
  ) {}

  @Get()
  @ZodResponse({
    description:
      "Delivery performance for the active organization over a date range",
    status: HttpStatus.OK,
    type: AnalyticsResponseDto,
  })
  async get(
    @Query() query: AnalyticsQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<AnalyticsResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    // Revenue, carrier cost and margin reveal carrier pay, shown only to
    // actors who may read rates.
    const permissionCheck = await this.authService.api.hasPermission({
      body: { organizationId, permissions: { rate: ["read"] } },
      headers: fromNodeHeaders(request.headers),
    });

    return this.analyticsService.getReport(
      organizationId,
      scope,
      query,
      permissionCheck?.success === true
    );
  }
}
