import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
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

import { AccessorialDecisionsService } from "./accessorial-decisions.service";
import { DeliveryAccessorialsReadService } from "./delivery-accessorials-read.service";
import {
  AccessorialDecisionDto,
  AdjustAccessorialDto,
} from "./dto/accessorial-decision.dto";
import {
  AccessorialResponseDto,
  DeliveryAccessorialsResponseDto,
} from "./dto/accessorial-read.dto";
import type {
  AccessorialResponseInput,
  DeliveryAccessorialsResponseInput,
} from "./dto/accessorial-read.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("deliveryId")
@Controller("deliveries/:deliveryId/accessorials")
export class AccessorialsController {
  constructor(
    private readonly reads: DeliveryAccessorialsReadService,
    private readonly decisions: AccessorialDecisionsService,
    private readonly authService: AuthService<Auth>
  ) {}

  @ZodResponse({
    description:
      "List a delivery's detention and lumper charges with per-stop evidence",
    status: HttpStatus.OK,
    type: DeliveryAccessorialsResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get()
  async list(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryAccessorialsResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    const permissionCheck = await this.authService.api.hasPermission({
      body: { organizationId, permissions: { rate: ["read"] } },
      headers: fromNodeHeaders(request.headers),
    });

    return this.reads.getDeliveryAccessorials(
      organizationId,
      deliveryId,
      permissionCheck?.success === true
    );
  }

  @ZodResponse({
    description: "Approve a pending or waived charge for billing",
    status: HttpStatus.OK,
    type: AccessorialResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ accessorial: ["decide"] })
  @Post(":accessorialId/approve")
  approve(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("accessorialId", ParseUUIDPipe) accessorialId: string,
    @Body() body: AccessorialDecisionDto,
    @Session() session: AppSession
  ): Promise<AccessorialResponseInput> {
    return this.decisions.approve(
      decisionScope(session, deliveryId, accessorialId),
      body
    );
  }

  @ZodResponse({
    description: "Waive a pending or approved charge",
    status: HttpStatus.OK,
    type: AccessorialResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ accessorial: ["decide"] })
  @Post(":accessorialId/waive")
  waive(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("accessorialId", ParseUUIDPipe) accessorialId: string,
    @Body() body: AccessorialDecisionDto,
    @Session() session: AppSession
  ): Promise<AccessorialResponseInput> {
    return this.decisions.waive(
      decisionScope(session, deliveryId, accessorialId),
      body
    );
  }

  @ZodResponse({
    description:
      "Adjust a charge's billable minutes or amount; a note is required",
    status: HttpStatus.OK,
    type: AccessorialResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ accessorial: ["decide"] })
  @Post(":accessorialId/adjust")
  adjust(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("accessorialId", ParseUUIDPipe) accessorialId: string,
    @Body() body: AdjustAccessorialDto,
    @Session() session: AppSession
  ): Promise<AccessorialResponseInput> {
    return this.decisions.adjust(
      decisionScope(session, deliveryId, accessorialId),
      body
    );
  }

  @ZodResponse({
    description:
      "Mark an approved charge to the customer as billed; billed charges are final",
    status: HttpStatus.OK,
    type: AccessorialResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ accessorial: ["settle"] })
  @Post(":accessorialId/bill")
  bill(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("accessorialId", ParseUUIDPipe) accessorialId: string,
    @Body() body: AccessorialDecisionDto,
    @Session() session: AppSession
  ): Promise<AccessorialResponseInput> {
    return this.decisions.bill(
      decisionScope(session, deliveryId, accessorialId),
      body
    );
  }

  @ZodResponse({
    description:
      "Mark an approved charge owed to the carrier as paid; paid charges are final",
    status: HttpStatus.OK,
    type: AccessorialResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ accessorial: ["settle"] })
  @Post(":accessorialId/mark-paid")
  markPaid(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("accessorialId", ParseUUIDPipe) accessorialId: string,
    @Body() body: AccessorialDecisionDto,
    @Session() session: AppSession
  ): Promise<AccessorialResponseInput> {
    return this.decisions.markPaid(
      decisionScope(session, deliveryId, accessorialId),
      body
    );
  }
}

function decisionScope(
  session: AppSession,
  deliveryId: string,
  accessorialId: string
) {
  return {
    organizationId: requireActiveOrganizationId(session),
    deliveryId,
    accessorialId,
    actorId: session.user.id,
  };
}
