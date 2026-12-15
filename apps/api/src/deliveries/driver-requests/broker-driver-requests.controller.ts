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
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { BrokerDriverRequestsService } from "./broker-driver-requests.service";
import {
  DriverRequestActionResponseDto,
  recipientOf,
  SendDriverRequestDto,
} from "./dto/driver-request.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("id")
@Controller("deliveries")
export class BrokerDriverRequestsController {
  constructor(
    private readonly brokerDriverRequestsService: BrokerDriverRequestsService
  ) {}

  @ZodResponse({
    description: "Create or reassign a driver request",
    status: HttpStatus.CREATED,
    type: DriverRequestActionResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["assign"] })
  @Post(":id/requests")
  sendDriverRequest(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: SendDriverRequestDto,
    @Session() session: AppSession
  ) {
    const organizationId = requireActiveOrganizationId(session);

    return this.brokerDriverRequestsService.send(
      organizationId,
      id,
      session.user.id,
      recipientOf(body),
      body.expiresAt ? new Date(body.expiresAt) : null
    );
  }

  @ZodResponse({
    description: "Revoke an active driver request",
    status: HttpStatus.OK,
    type: DriverRequestActionResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["assign"] })
  @Post(":id/requests/:requestId/revoke")
  revokeDriverRequest(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ) {
    const organizationId = requireActiveOrganizationId(session);

    return this.brokerDriverRequestsService.revoke(
      organizationId,
      id,
      requestId,
      session.user.id
    );
  }

  @ZodResponse({
    description: "Retry a failed driver request email",
    status: HttpStatus.OK,
    type: DriverRequestActionResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["assign"] })
  @Post(":id/requests/:requestId/retry-email")
  retryDriverRequestEmail(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ) {
    const organizationId = requireActiveOrganizationId(session);

    return this.brokerDriverRequestsService.retryEmail(
      organizationId,
      id,
      requestId
    );
  }
}
