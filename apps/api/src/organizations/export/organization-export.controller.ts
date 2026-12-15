import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { hours, Throttle } from "@nestjs/throttler";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { AllowedWhileDeletionScheduled } from "@/core/organization-lock/organization-lock.decorator";

import { requireActiveOrganizationId } from "../organization-session";
import {
  ExportDownloadResponseDto,
  OrganizationExportResponseDto,
} from "./dto/organization-export.dto";
import type {
  ExportDownloadResponseInput,
  OrganizationExportResponseInput,
} from "./dto/organization-export.dto";
import { OrganizationExportService } from "./organization-export.service";

/** The active organization's data export; owners only. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ organization: ["delete"] })
@Controller("organizations/export")
export class OrganizationExportController {
  constructor(private readonly exports: OrganizationExportService) {}

  @ZodResponse({
    description: "The organization's latest data export",
    status: HttpStatus.OK,
    type: OrganizationExportResponseDto,
  })
  @Get()
  getLatest(
    @Session() session: AppSession
  ): Promise<OrganizationExportResponseInput> {
    return this.exports.getLatest(requireActiveOrganizationId(session));
  }

  @ZodResponse({
    description: "Start preparing an export of the organization's records",
    status: HttpStatus.ACCEPTED,
    type: OrganizationExportResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.TOO_MANY_REQUESTS)
  @AllowedWhileDeletionScheduled()
  @Throttle({ long: { blockDuration: hours(1), limit: 10, ttl: hours(1) } })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post()
  request(
    @Session() session: AppSession
  ): Promise<OrganizationExportResponseInput> {
    return this.exports.request(
      requireActiveOrganizationId(session),
      session.user.id
    );
  }

  @ZodResponse({
    description: "A short-lived download link for a ready export",
    status: HttpStatus.OK,
    type: ExportDownloadResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @Get(":exportId/download-url")
  downloadUrl(
    @Param("exportId", ParseUUIDPipe) exportId: string,
    @Session() session: AppSession
  ): Promise<ExportDownloadResponseInput> {
    return this.exports.createDownloadUrl(
      requireActiveOrganizationId(session),
      exportId
    );
  }
}
