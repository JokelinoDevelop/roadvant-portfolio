import {
  Body,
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
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { CustomerNoticesService } from "./customer-notices.service";
import {
  SendCustomerNoticeDto,
  SentCustomerNoticeResponseDto,
} from "./dto/send-customer-notice.dto";
import type { SentCustomerNoticeInput } from "./dto/send-customer-notice.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ delivery: ["update"] })
@RequireDeliveryInScope("id")
@Controller("deliveries")
export class CustomerNoticesController {
  constructor(private readonly notices: CustomerNoticesService) {}

  @ZodResponse({
    description:
      "Email the customer that the load runs late, with the live ETA at its next stop",
    status: HttpStatus.CREATED,
    type: SentCustomerNoticeResponseDto,
  })
  @ApiErrors(
    HttpStatus.CONFLICT,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.BAD_GATEWAY
  )
  @IdempotentRoute()
  @Post(":id/customer-notices")
  send(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: SendCustomerNoticeDto,
    @Session() session: AppSession
  ): Promise<SentCustomerNoticeInput> {
    return this.notices.send(
      requireActiveOrganizationId(session),
      id,
      session.user.id,
      body
    );
  }
}
