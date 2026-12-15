import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import {
  TrackingPointsQueryDto,
  TrackingPointsResponseDto,
  TrackingSessionsResponseDto,
} from "./dto/tracking-history.dto";
import type {
  TrackingPointsResponseInput,
  TrackingSessionsResponseInput,
} from "./dto/tracking-history.dto";
import { TrackingHistoryService } from "./tracking-history.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("deliveryId")
@Controller("deliveries")
export class TrackingHistoryController {
  constructor(private readonly history: TrackingHistoryService) {}

  @ZodResponse({
    description: "List the delivery's recorded tracking sessions",
    status: HttpStatus.OK,
    type: TrackingSessionsResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get(":deliveryId/tracking-sessions")
  listSessions(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession
  ): Promise<TrackingSessionsResponseInput> {
    return this.history.listSessions(
      requireActiveOrganizationId(session),
      deliveryId
    );
  }

  @ZodResponse({
    description:
      "Page through recorded points in capture-time order, optionally for one session",
    status: HttpStatus.OK,
    type: TrackingPointsResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get(":deliveryId/tracking-points")
  listPoints(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Query() query: TrackingPointsQueryDto,
    @Session() session: AppSession
  ): Promise<TrackingPointsResponseInput> {
    return this.history.listPoints(
      requireActiveOrganizationId(session),
      deliveryId,
      query
    );
  }
}
