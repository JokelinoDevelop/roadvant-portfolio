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

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireCustomerInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { CustomerLocationsService } from "./customer-locations.service";
import {
  CreateCustomerLocationDto,
  CustomerLocationListQueryDto,
  CustomerLocationListResponseDto,
  CustomerLocationResponseDto,
  UpdateCustomerLocationDto,
} from "./dto/customer-location.dto";
import type {
  CustomerLocationListResponseInput,
  CustomerLocationResponseInput,
} from "./dto/customer-location.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireCustomerInScope("customerId")
@Controller("customers/:customerId/locations")
export class CustomerLocationsController {
  constructor(private readonly locations: CustomerLocationsService) {}

  @RequireOrganizationPermissions({ customer: ["read"] })
  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: CustomerLocationListResponseDto })
  list(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Query() query: CustomerLocationListQueryDto,
    @Session() session: AppSession
  ): Promise<CustomerLocationListResponseInput> {
    return this.locations.list(
      locationScope(session, customerId),
      query.includeArchived
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @IdempotentRoute()
  @Post()
  @ZodResponse({
    status: HttpStatus.CREATED,
    type: CustomerLocationResponseDto,
  })
  create(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Body() body: CreateCustomerLocationDto,
    @Session() session: AppSession
  ): Promise<CustomerLocationResponseInput> {
    return this.locations.create(locationScope(session, customerId), body);
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @Patch(":locationId")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerLocationResponseDto })
  update(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("locationId", ParseUUIDPipe) locationId: string,
    @Body() body: UpdateCustomerLocationDto,
    @Session() session: AppSession
  ): Promise<CustomerLocationResponseInput> {
    return this.locations.update(
      locationScope(session, customerId),
      locationId,
      body
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @Post(":locationId/archive")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerLocationResponseDto })
  archive(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("locationId", ParseUUIDPipe) locationId: string,
    @Session() session: AppSession
  ): Promise<CustomerLocationResponseInput> {
    return this.locations.archive(
      locationScope(session, customerId),
      locationId
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @Post(":locationId/unarchive")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerLocationResponseDto })
  unarchive(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("locationId", ParseUUIDPipe) locationId: string,
    @Session() session: AppSession
  ): Promise<CustomerLocationResponseInput> {
    return this.locations.unarchive(
      locationScope(session, customerId),
      locationId
    );
  }
}

function locationScope(session: AppSession, customerId: string) {
  return { organizationId: requireActiveOrganizationId(session), customerId };
}
