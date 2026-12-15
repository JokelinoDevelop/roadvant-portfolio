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

import { StopVisitsResponseDto } from "./dto/stop-visits.dto";
import type { StopVisitsResponseInput } from "./dto/stop-visits.dto";
import { StopVisitsReadService } from "./stop-visits-read.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("deliveryId")
@Controller("deliveries")
export class StopVisitsController {
  constructor(private readonly visits: StopVisitsReadService) {}

  @ZodResponse({
    description:
      "List the delivery's detected stop visits (geofence facts), oldest first",
    status: HttpStatus.OK,
    type: StopVisitsResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get(":deliveryId/stop-visits")
  list(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession
  ): Promise<StopVisitsResponseInput> {
    return this.visits.list(requireActiveOrganizationId(session), deliveryId);
  }
}
