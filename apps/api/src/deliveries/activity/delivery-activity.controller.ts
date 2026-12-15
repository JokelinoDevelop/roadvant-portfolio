import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
} from "@nestjs/common";
import { AuthService, Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import type { AppSession, Auth } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { ActivityService } from "./activity.service";
import { ActivityQueryDto, ActivityResponseDto } from "./dto/activity.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("id")
@Controller("deliveries")
export class DeliveryActivityController {
  constructor(
    private readonly activityService: ActivityService,
    private readonly authService: AuthService<Auth>
  ) {}

  @ZodResponse({
    description: "List delivery activity",
    status: HttpStatus.OK,
    type: ActivityResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get(":id/activity")
  async listActivity(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: ActivityQueryDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ) {
    const organizationId = requireActiveOrganizationId(session);

    const permissionCheck = await this.authService.api.hasPermission({
      body: { organizationId, permissions: { rate: ["read"] } },
      headers: fromNodeHeaders(request.headers),
    });

    return this.activityService.list(
      organizationId,
      id,
      query,
      permissionCheck?.success === true
    );
  }
}
