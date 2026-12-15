import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import { AuthService, Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import { CustomerPerformanceService } from "@/analytics/customer-performance.service";
import { CustomerPerformanceQueryDto } from "@/analytics/dto/customer-performance-query.dto";
import { CustomerPerformanceResponseDto } from "@/analytics/dto/customer-performance.dto";
import type { CustomerPerformanceResponseInput } from "@/analytics/dto/customer-performance.dto";
import type { AppSession, Auth } from "@/auth/auth.config";
import { resolveMemberPermissions } from "@/auth/member-permissions";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  RequireCustomerInScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { CustomersService } from "./customers.service";
import {
  CustomerListQueryDto,
  CustomerListResponseDto,
} from "./dto/customer-list.dto";
import type { CustomerListResponseInput } from "./dto/customer-list.dto";
import type { CustomerResponseInput } from "./dto/customer-read.dto";
import { CustomerResponseDto } from "./dto/customer-read.dto";
import {
  CreateCustomerDto,
  CustomerTeamsResponseDto,
  SetCustomerTeamsDto,
  UpdateCustomerDto,
} from "./dto/customer-write.dto";
import type { CustomerTeamsResponseInput } from "./dto/customer-write.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("customers")
export class CustomersController {
  constructor(
    private readonly customersService: CustomersService,
    private readonly performance: CustomerPerformanceService,
    private readonly authService: AuthService<Auth>
  ) {}

  @RequireOrganizationPermissions({ customer: ["read"] })
  @WithCustomerScope()
  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: CustomerListResponseDto })
  list(
    @Query() query: CustomerListQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<CustomerListResponseInput> {
    return this.customersService.list(
      requireActiveOrganizationId(session),
      scope,
      query
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @WithCustomerScope()
  @IdempotentRoute()
  @Post()
  @ApiErrors(HttpStatus.CONFLICT)
  @ZodResponse({ status: HttpStatus.CREATED, type: CustomerResponseDto })
  async create(
    @Body() body: CreateCustomerDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<CustomerResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    const can = await resolveMemberPermissions(
      this.authService,
      organizationId,
      fromNodeHeaders(request.headers)
    );

    return this.customersService.create(
      organizationId,
      {
        actorId: session.user.id,
        scope,
        canManageTeams: can({ team: ["update"] }),
      },
      body
    );
  }

  @RequireOrganizationPermissions({ customer: ["read"] })
  @RequireCustomerInScope("id")
  @Get(":id")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerResponseDto })
  get(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<CustomerResponseInput> {
    return this.customersService.read(requireActiveOrganizationId(session), id);
  }

  @RequireOrganizationPermissions({ customer: ["read"] })
  @RequireCustomerInScope("id")
  @Get(":id/performance")
  @ZodResponse({
    description:
      "The customer's loads, on-time and dwell at its stops, and detention charged to it, all-time or for loads created in a date range",
    status: HttpStatus.OK,
    type: CustomerPerformanceResponseDto,
  })
  async getPerformance(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: CustomerPerformanceQueryDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<CustomerPerformanceResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    // Resolves the customer within the organization: another tenant's is a 404.
    await this.customersService.get(organizationId, id);

    const range =
      query.from && query.to ? { from: query.from, to: query.to } : null;

    // Revenue reveals rates, shown only to actors who may read them.
    const permissionCheck = await this.authService.api.hasPermission({
      body: { organizationId, permissions: { rate: ["read"] } },
      headers: fromNodeHeaders(request.headers),
    });

    return this.performance.getPerformance(
      organizationId,
      id,
      range,
      permissionCheck?.success === true
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @RequireCustomerInScope("id")
  @Patch(":id")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerResponseDto })
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateCustomerDto,
    @Session() session: AppSession
  ): Promise<CustomerResponseInput> {
    return this.customersService.update(
      requireActiveOrganizationId(session),
      id,
      body
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @RequireCustomerInScope("id")
  @Post(":id/archive")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerResponseDto })
  archive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<CustomerResponseInput> {
    return this.customersService.archive(
      requireActiveOrganizationId(session),
      id
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @RequireCustomerInScope("id")
  @Post(":id/unarchive")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerResponseDto })
  unarchive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<CustomerResponseInput> {
    return this.customersService.unarchive(
      requireActiveOrganizationId(session),
      id
    );
  }

  @RequireOrganizationPermissions({ team: ["update"] })
  @RequireCustomerInScope("id")
  @Put(":id/teams")
  @ZodResponse({
    description: "Replace the teams a customer is on",
    status: HttpStatus.OK,
    type: CustomerTeamsResponseDto,
  })
  setTeams(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: SetCustomerTeamsDto,
    @Session() session: AppSession
  ): Promise<CustomerTeamsResponseInput> {
    return this.customersService.setTeams(
      requireActiveOrganizationId(session),
      session.user.id,
      id,
      body.teamIds
    );
  }
}
