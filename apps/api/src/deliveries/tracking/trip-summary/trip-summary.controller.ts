import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { TripSummaryResponseDto } from "./dto/trip-summary.dto";
import type { TripSummaryResponseInput } from "./dto/trip-summary.dto";
import { TripSummaryService } from "./trip-summary.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("deliveryId")
@Controller("deliveries")
export class TripSummaryController {
  constructor(private readonly tripSummary: TripSummaryService) {}

  @ZodResponse({
    description:
      "Distance, driving and stopped time, and per-stop dwell and punctuality",
    status: HttpStatus.OK,
    type: TripSummaryResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get(":deliveryId/trip-summary")
  get(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession
  ): Promise<TripSummaryResponseInput> {
    return this.tripSummary.getSummary(
      requireActiveOrganizationId(session),
      deliveryId
    );
  }
}
