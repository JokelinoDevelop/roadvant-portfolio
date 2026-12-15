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
import { requireActiveOrganizationId } from "@/organizations/organization-session";

import { CarrierDriversService } from "./carrier-drivers.service";
import {
  CarrierDriverListQueryDto,
  CarrierDriverListResponseDto,
  CarrierDriverResponseDto,
  CreateCarrierDriverDto,
  UpdateCarrierDriverDto,
} from "./dto/carrier-driver.dto";
import type {
  CarrierDriverListResponseInput,
  CarrierDriverResponseInput,
} from "./dto/carrier-driver.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("carriers/:carrierId/drivers")
export class CarrierDriversController {
  constructor(private readonly drivers: CarrierDriversService) {}

  @Get()
  @RequireOrganizationPermissions({ carrier: ["read"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierDriverListResponseDto })
  list(
    @Param("carrierId", ParseUUIDPipe) carrierId: string,
    @Query() query: CarrierDriverListQueryDto,
    @Session() session: AppSession
  ): Promise<CarrierDriverListResponseInput> {
    return this.drivers.list(
      driverScope(session, carrierId),
      query.includeArchived
    );
  }

  @Post()
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ carrier: ["update"] })
  @ZodResponse({ status: HttpStatus.CREATED, type: CarrierDriverResponseDto })
  create(
    @Param("carrierId", ParseUUIDPipe) carrierId: string,
    @Body() body: CreateCarrierDriverDto,
    @Session() session: AppSession
  ): Promise<CarrierDriverResponseInput> {
    return this.drivers.create(driverScope(session, carrierId), body);
  }

  @Patch(":driverId")
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ carrier: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierDriverResponseDto })
  update(
    @Param("carrierId", ParseUUIDPipe) carrierId: string,
    @Param("driverId", ParseUUIDPipe) driverId: string,
    @Body() body: UpdateCarrierDriverDto,
    @Session() session: AppSession
  ): Promise<CarrierDriverResponseInput> {
    return this.drivers.update(driverScope(session, carrierId), driverId, body);
  }

  @Post(":driverId/archive")
  @RequireOrganizationPermissions({ carrier: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierDriverResponseDto })
  archive(
    @Param("carrierId", ParseUUIDPipe) carrierId: string,
    @Param("driverId", ParseUUIDPipe) driverId: string,
    @Session() session: AppSession
  ): Promise<CarrierDriverResponseInput> {
    return this.drivers.archive(driverScope(session, carrierId), driverId);
  }

  @Post(":driverId/unarchive")
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ carrier: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: CarrierDriverResponseDto })
  unarchive(
    @Param("carrierId", ParseUUIDPipe) carrierId: string,
    @Param("driverId", ParseUUIDPipe) driverId: string,
    @Session() session: AppSession
  ): Promise<CarrierDriverResponseInput> {
    return this.drivers.unarchive(driverScope(session, carrierId), driverId);
  }
}

function driverScope(session: AppSession, carrierId: string) {
  return { organizationId: requireActiveOrganizationId(session), carrierId };
}
