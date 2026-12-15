import { Controller, Get, HttpStatus, Query } from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { DeliveryScheduleService } from "./delivery-schedule.service";
import {
  DeliveryScheduleQueryDto,
  DeliveryScheduleResponseDto,
} from "./dto/delivery-schedule.dto";
import type { DeliveryScheduleResponseInput } from "./dto/delivery-schedule.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("deliveries")
export class DeliveryScheduleController {
  constructor(private readonly schedule: DeliveryScheduleService) {}

  @ZodResponse({
    description:
      "Loads on the road within a range of days, with who runs each, for the board's schedule",
    status: HttpStatus.OK,
    type: DeliveryScheduleResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @WithCustomerScope()
  @Get("schedule")
  find(
    @Query() query: DeliveryScheduleQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<DeliveryScheduleResponseInput> {
    return this.schedule.find(
      requireActiveOrganizationId(session),
      session.user.id,
      scope,
      query
    );
  }
}
