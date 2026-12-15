import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { AuthService, Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import { CarrierPerformanceService } from "@/analytics/carrier-performance.service";
import { CarrierPerformanceResponseDto } from "@/analytics/dto/carrier-performance.dto";
import type { CarrierPerformanceResponseInput } from "@/analytics/dto/carrier-performance.dto";
import type { AppSession, Auth } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { assertMayWriteRates, sendsAny } from "@/auth/rate-write-access";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { CarriersService } from "./carriers.service";
import {
  CarrierListQueryDto,
  CarrierListResponseDto,
} from "./dto/carrier-list.dto";
import type { CarrierListResponseInput } from "./dto/carrier-list.dto";
import { CarrierResponseDto } from "./dto/carrier-read.dto";
import type { CarrierResponseInput } from "./dto/carrier-read.dto";
import { CreateCarrierDto, UpdateCarrierDto } from "./dto/carrier-write.dto";

/** A carrier's detention terms: what it is owed, so carrier pay. */
const CARRIER_PAY_FIELDS = [
  "detentionFreeMinutes",
  "detentionRateCents",
] as const;

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("carriers")
export class CarriersController {
  constructor(
    private readonly carriersService: CarriersService,
    private readonly performance: CarrierPerformanceService,
    private readonly authService: AuthService<Auth>
  ) {}

  @Get()
  @RequireOrganizationPermissions({ carrier: ["read"] })
  @WithCustomerScope()
  @ZodResponse({ status: HttpStatus.OK, type: CarrierListResponseDto })
  list(
    @Query() query: CarrierListQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<CarrierListResponseInput> {
    return this.carriersService.list(
      requireActiveOrganizationId(session),
      scope,
      query
    );
  }

  @Post()
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ carrier: ["create"] })
  @ZodResponse({ status: HttpStatus.CREATED, type: CarrierResponseDto })
  async create(
    @Body() body: CreateCarrierDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CarrierResponseInput> {
    const organizationId = requireActiveOrganizationId(session);
    const headers = fromNodeHeaders(request.headers);

    await assertMayWriteRates(
      this.authService,
      organizationId,
      headers,
      sendsAny(body, CARRIER_PAY_FIELDS)
    );

    return this.withVisibleTerms(
      organizationId,
      headers,
      this.carriersService.create(organizationId, session.user.id, body)
    );
  }

  @Get(":id")
  @RequireOrganizationPermissions({ carrier: ["read"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierResponseDto })
  get(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CarrierResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.withVisibleTerms(
      organizationId,
      fromNodeHeaders(request.headers),
      this.carriersService.get(organizationId, id)
    );
  }

  @Get(":id/performance")
  @RequireOrganizationPermissions({ carrier: ["read"], delivery: ["read"] })
  @WithCustomerScope()
  @ZodResponse({
    description:
      "The carrier's loads, on-time and dwell at its stops, and detention owed to it",
    status: HttpStatus.OK,
    type: CarrierPerformanceResponseDto,
  })
  async getPerformance(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<CarrierPerformanceResponseInput> {
    const organizationId = requireActiveOrganizationId(session);
    await this.carriersService.get(organizationId, id);

    // Detention owed is carrier pay, shown only to actors who may read rates.
    const permissionCheck = await this.authService.api.hasPermission({
      body: { organizationId, permissions: { rate: ["read"] } },
      headers: fromNodeHeaders(request.headers),
    });

    return this.performance.getPerformance(
      organizationId,
      id,
      scope,
      permissionCheck?.success === true
    );
  }

  @Patch(":id")
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ carrier: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierResponseDto })
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateCarrierDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CarrierResponseInput> {
    const organizationId = requireActiveOrganizationId(session);
    const headers = fromNodeHeaders(request.headers);

    await assertMayWriteRates(
      this.authService,
      organizationId,
      headers,
      sendsAny(body, CARRIER_PAY_FIELDS)
    );

    return this.withVisibleTerms(
      organizationId,
      headers,
      this.carriersService.update(organizationId, id, body)
    );
  }

  @Post(":id/block")
  @RequireOrganizationPermissions({ carrier: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierResponseDto })
  block(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CarrierResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.withVisibleTerms(
      organizationId,
      fromNodeHeaders(request.headers),
      this.carriersService.block(organizationId, id)
    );
  }

  @Post(":id/unblock")
  @RequireOrganizationPermissions({ carrier: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierResponseDto })
  unblock(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CarrierResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.withVisibleTerms(
      organizationId,
      fromNodeHeaders(request.headers),
      this.carriersService.unblock(organizationId, id)
    );
  }

  @Post(":id/archive")
  @RequireOrganizationPermissions({ carrier: ["archive"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierResponseDto })
  archive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CarrierResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.withVisibleTerms(
      organizationId,
      fromNodeHeaders(request.headers),
      this.carriersService.archive(organizationId, id)
    );
  }

  @Post(":id/unarchive")
  @RequireOrganizationPermissions({ carrier: ["archive"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierResponseDto })
  unarchive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CarrierResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.withVisibleTerms(
      organizationId,
      fromNodeHeaders(request.headers),
      this.carriersService.unarchive(organizationId, id)
    );
  }

  /**
   * Detention terms are carrier pay, cleared for actors who cannot read rates.
   * The write (if any) has already been authorized by the endpoint.
   */
  private async withVisibleTerms(
    organizationId: string,
    headers: Headers,
    carrier: Promise<CarrierResponseInput>
  ): Promise<CarrierResponseInput> {
    const [loaded, permissionCheck] = await Promise.all([
      carrier,
      this.authService.api.hasPermission({
        body: { organizationId, permissions: { rate: ["read"] } },
        headers,
      }),
    ]);

    return permissionCheck?.success === true
      ? loaded
      : { ...loaded, detentionFreeMinutes: null, detentionRateCents: null };
  }
}
