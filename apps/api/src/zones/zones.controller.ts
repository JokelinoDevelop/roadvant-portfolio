import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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

import {
  CreateZoneDto,
  UpdateZoneDto,
  ZoneListQueryDto,
  ZoneListResponseDto,
  ZoneResponseDto,
} from "./dto/zone.dto";
import type { ZoneListResponseInput, ZoneResponseInput } from "./dto/zone.dto";
import { ZonesService } from "./zones.service";

/**
 * Company zones. Everyone who reads deliveries sees them on the maps; only
 * owners and managers, who manage the organization's settings, change them.
 */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("zones")
export class ZonesController {
  constructor(private readonly zones: ZonesService) {}

  @Get()
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @ZodResponse({ status: HttpStatus.OK, type: ZoneListResponseDto })
  list(
    @Query() query: ZoneListQueryDto,
    @Session() session: AppSession
  ): Promise<ZoneListResponseInput> {
    return this.zones.list(
      requireActiveOrganizationId(session),
      query.includeArchived
    );
  }

  @IdempotentRoute()
  @Post()
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ organization: ["update"] })
  @ZodResponse({ status: HttpStatus.CREATED, type: ZoneResponseDto })
  create(
    @Body() body: CreateZoneDto,
    @Session() session: AppSession
  ): Promise<ZoneResponseInput> {
    return this.zones.create(
      requireActiveOrganizationId(session),
      session.user.id,
      body
    );
  }

  @Patch(":id")
  @RequireOrganizationPermissions({ organization: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: ZoneResponseDto })
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateZoneDto,
    @Session() session: AppSession
  ): Promise<ZoneResponseInput> {
    return this.zones.update(requireActiveOrganizationId(session), id, body);
  }

  @Post(":id/archive")
  @RequireOrganizationPermissions({ organization: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: ZoneResponseDto })
  archive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<ZoneResponseInput> {
    return this.zones.archive(requireActiveOrganizationId(session), id);
  }

  @Post(":id/unarchive")
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ organization: ["update"] })
  @ZodResponse({ status: HttpStatus.OK, type: ZoneResponseDto })
  unarchive(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<ZoneResponseInput> {
    return this.zones.unarchive(requireActiveOrganizationId(session), id);
  }

  @RequireOrganizationPermissions({ organization: ["update"] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(":id")
  async delete(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<void> {
    await this.zones.delete(requireActiveOrganizationId(session), id);
  }
}
