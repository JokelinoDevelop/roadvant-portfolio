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
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import { RosterDriverPerformanceResponseDto } from "@/analytics/dto/roster-driver-performance.dto";
import type { RosterDriverPerformanceResponseInput } from "@/analytics/dto/roster-driver-performance.dto";
import { RosterDriverPerformanceService } from "@/analytics/roster-driver-performance.service";
import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import {
  RosterDriverCandidatesQueryDto,
  RosterDriverCandidatesResponseDto,
} from "./candidates/dto/roster-driver-candidates.dto";
import type { RosterDriverCandidatesResponseInput } from "./candidates/dto/roster-driver-candidates.dto";
import { RosterDriverPositionsResponseDto } from "./candidates/dto/roster-driver-positions.dto";
import type { RosterDriverPositionsResponseInput } from "./candidates/dto/roster-driver-positions.dto";
import { RosterDriverCandidatesService } from "./candidates/roster-driver-candidates.service";
import {
  RosterDriverListQueryDto,
  RosterDriverListResponseDto,
} from "./dto/roster-driver-list.dto";
import type { RosterDriverListResponseInput } from "./dto/roster-driver-list.dto";
import { RosterDriverResponseDto } from "./dto/roster-driver-read.dto";
import type { RosterDriverResponseInput } from "./dto/roster-driver-read.dto";
import {
  CreateRosterDriverDto,
  UpdateRosterDriverDto,
} from "./dto/roster-driver-write.dto";
import { RosterDriversService } from "./roster-drivers.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
// Availability names a driver's load only when its customer is in the viewer's scope.
@WithCustomerScope()
@Controller("roster-drivers")
export class RosterDriversController {
  constructor(
    private readonly rosterDrivers: RosterDriversService,
    private readonly performance: RosterDriverPerformanceService,
    private readonly candidates: RosterDriverCandidatesService
  ) {}

  @Get()
  @RequireOrganizationPermissions({ rosterDriver: ["read"] })
  @ZodResponse({ status: HttpStatus.OK, type: RosterDriverListResponseDto })
  list(
    @Query() query: RosterDriverListQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverListResponseInput> {
    return this.rosterDrivers.list(
      requireActiveOrganizationId(session),
      scope,
      query
    );
  }

  @Post()
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ rosterDriver: ["create"] })
  @ZodResponse({ status: HttpStatus.CREATED, type: RosterDriverResponseDto })
  create(
    @Body() body: CreateRosterDriverDto,
    @Session() session: AppSession
  ): Promise<RosterDriverResponseInput> {
    return this.rosterDrivers.create(
      requireActiveOrganizationId(session),
      session.user.id,
      body
    );
  }

  /**
   * Every current driver ranked for a pickup, best first. Declared before
   * `:id` so the path is not read as a driver id.
   */
  @Get("candidates")
  @RequireOrganizationPermissions({
    rosterDriver: ["read"],
    delivery: ["read"],
  })
  @ZodResponse({
    status: HttpStatus.OK,
    type: RosterDriverCandidatesResponseDto,
  })
  listCandidates(
    @Query() query: RosterDriverCandidatesQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverCandidatesResponseInput> {
    return this.candidates.rank(
      requireActiveOrganizationId(session),
      scope,
      query
    );
  }

  /**
   * Where every current driver is, for the roster's map. Declared before
   * `:id` so the path is not read as a driver id.
   */
  @Get("positions")
  @RequireOrganizationPermissions({ rosterDriver: ["read"] })
  @ZodResponse({
    status: HttpStatus.OK,
    type: RosterDriverPositionsResponseDto,
  })
  listPositions(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverPositionsResponseInput> {
    return this.candidates.locate(requireActiveOrganizationId(session), scope);
  }

  @Get(":id")
  @RequireOrganizationPermissions({ rosterDriver: ["read"] })
  @ZodResponse({ status: HttpStatus.OK, type: RosterDriverResponseDto })
  get(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverResponseInput> {
    return this.rosterDrivers.get(
      requireActiveOrganizationId(session),
      id,
      scope
    );
  }

  @Get(":id/performance")
  @RequireOrganizationPermissions({
    rosterDriver: ["read"],
    delivery: ["read"],
  })
  @ZodResponse({
    description:
      "The driver's loads, and on-time and dwell at the stops of their completed loads",
    status: HttpStatus.OK,
    type: RosterDriverPerformanceResponseDto,
  })
  async getPerformance(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverPerformanceResponseInput> {
    const organizationId = requireActiveOrganizationId(session);
    await this.rosterDrivers.get(organizationId, id, scope);

    return this.performance.getPerformance(organizationId, id, scope);
  }

  @Patch(":id")
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ rosterDriver: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: RosterDriverResponseDto })
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateRosterDriverDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverResponseInput> {
    return this.rosterDrivers.update(
      requireActiveOrganizationId(session),
      id,
      scope,
      body
    );
  }

  @Post(":id/archive")
  @RequireOrganizationPermissions({ rosterDriver: ["archive"] })
  @ZodResponse({ status: HttpStatus.OK, type: RosterDriverResponseDto })
  archive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverResponseInput> {
    return this.rosterDrivers.archive(
      requireActiveOrganizationId(session),
      id,
      scope
    );
  }

  @Post(":id/unarchive")
  @RequireOrganizationPermissions({ rosterDriver: ["archive"] })
  @ZodResponse({ status: HttpStatus.OK, type: RosterDriverResponseDto })
  unarchive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<RosterDriverResponseInput> {
    return this.rosterDrivers.unarchive(
      requireActiveOrganizationId(session),
      id,
      scope
    );
  }
}
