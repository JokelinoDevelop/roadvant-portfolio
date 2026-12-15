import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from "@nestjs/common";
import { hours, minutes, Throttle } from "@nestjs/throttler";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { AllowedWhileDeletionScheduled } from "@/core/organization-lock/organization-lock.decorator";

import { requireActiveOrganizationId } from "../organization-session";
import {
  OrganizationDeletionStatusDto,
  ScheduleOrganizationDeletionDto,
} from "./dto/organization-deletion.dto";
import type { OrganizationDeletionStatusInput } from "./dto/organization-deletion.dto";
import { OrganizationDeletionService } from "./organization-deletion.service";

/** Scheduling and cancelling the active organization's deletion; owners only. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.CONFLICT,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ organization: ["delete"] })
@Controller("organizations/deletion")
export class OrganizationDeletionController {
  constructor(private readonly deletion: OrganizationDeletionService) {}

  @ZodResponse({
    description: "Whether the organization is scheduled for deletion, and when",
    status: HttpStatus.OK,
    type: OrganizationDeletionStatusDto,
  })
  @Get()
  getStatus(
    @Session() session: AppSession
  ): Promise<OrganizationDeletionStatusInput> {
    return this.deletion.getStatus(requireActiveOrganizationId(session));
  }

  @ApiErrors(HttpStatus.TOO_MANY_REQUESTS)
  @Throttle({ long: { blockDuration: hours(1), limit: 5, ttl: hours(1) } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("code")
  sendCode(@Session() session: AppSession): Promise<void> {
    return this.deletion.sendCode(
      requireActiveOrganizationId(session),
      session.user
    );
  }

  @ZodResponse({
    description:
      "Schedule the organization for deletion in 30 days; it is read-only until then",
    status: HttpStatus.OK,
    type: OrganizationDeletionStatusDto,
  })
  @ApiErrors(HttpStatus.TOO_MANY_REQUESTS)
  @Throttle({ long: { blockDuration: minutes(15), limit: 10, ttl: hours(1) } })
  @HttpCode(HttpStatus.OK)
  @Post()
  schedule(
    @Body() body: ScheduleOrganizationDeletionDto,
    @Session() session: AppSession
  ): Promise<OrganizationDeletionStatusInput> {
    return this.deletion.schedule(
      requireActiveOrganizationId(session),
      session.user,
      body
    );
  }

  @ZodResponse({
    description: "Cancel a scheduled deletion and unlock the organization",
    status: HttpStatus.OK,
    type: OrganizationDeletionStatusDto,
  })
  @AllowedWhileDeletionScheduled()
  @HttpCode(HttpStatus.OK)
  @Post("cancel")
  cancel(
    @Session() session: AppSession
  ): Promise<OrganizationDeletionStatusInput> {
    return this.deletion.cancel(requireActiveOrganizationId(session));
  }
}
