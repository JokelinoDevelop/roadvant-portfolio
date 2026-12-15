import {
  Controller,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { DeliveryCheckInsService } from "./delivery-check-ins.service";
import { CheckInResponseDto } from "./dto/check-in.dto";
import type { CheckInInput } from "./dto/check-in.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("id")
@Controller("deliveries")
export class DeliveryCheckInsController {
  constructor(private readonly checkIns: DeliveryCheckInsService) {}

  @ZodResponse({
    description:
      "Ask the delivery's driver to check in; they reply in the driver app once stopped",
    status: HttpStatus.CREATED,
    type: CheckInResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @Post(":id/check-ins")
  request(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<CheckInInput> {
    return this.checkIns.requestManual(
      requireActiveOrganizationId(session),
      id,
      session.user.id
    );
  }
}
