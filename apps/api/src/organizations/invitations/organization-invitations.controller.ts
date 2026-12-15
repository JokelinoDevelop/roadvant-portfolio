import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Request,
} from "@nestjs/common";
import { ApiNoContentResponse } from "@nestjs/swagger";
import { Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";

import {
  ActionableOrganizationInvitationResponseDto,
  ListOrganizationInvitationsResponseDto,
} from "../dto/actionable-organization-invitation.dto";
import type { IActionableOrganizationInvitationInput } from "../dto/actionable-organization-invitation.dto";
import {
  CreateOrganizationInvitationDto,
  CreateOrganizationInvitationResponseDto,
} from "../dto/create-organization-invitation.dto";
import type { ICreateOrganizationInvitationResponseInput } from "../dto/create-organization-invitation.dto";
import { OrganizationInvitationsService } from "../invitations/organization-invitations.service";
import { requireActiveOrganizationId } from "../organization-session";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("organizations/invitations")
export class OrganizationInvitationsController {
  constructor(
    private readonly invitationsService: OrganizationInvitationsService
  ) {}

  @ZodResponse({
    description: "Invite a member to the active organization",
    status: HttpStatus.CREATED,
    type: CreateOrganizationInvitationResponseDto,
  })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.FORBIDDEN)
  @RequireOrganizationPermissions({ invitation: ["create"] })
  @IdempotentRoute()
  @Post()
  create(
    @Body() body: CreateOrganizationInvitationDto,
    @Session() session: AppSession,
    @Request() request: ExpressRequest
  ): Promise<ICreateOrganizationInvitationResponseInput> {
    const activeOrganizationId = requireActiveOrganizationId(session);

    return this.invitationsService.create(
      body,
      activeOrganizationId,
      fromNodeHeaders(request.headers)
    );
  }

  @ZodResponse({
    description: "List pending invitations for the active organization",
    status: HttpStatus.OK,
    type: ListOrganizationInvitationsResponseDto,
  })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.FORBIDDEN)
  @RequireOrganizationPermissions({ invitation: ["list"] })
  @Get()
  list(
    @Session() session: AppSession
  ): Promise<IActionableOrganizationInvitationInput[]> {
    const activeOrganizationId = requireActiveOrganizationId(session);

    return this.invitationsService.list(activeOrganizationId);
  }

  @ZodResponse({
    description: "Resend a pending invitation for the active organization",
    status: HttpStatus.OK,
    type: ActionableOrganizationInvitationResponseDto,
  })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND)
  @RequireOrganizationPermissions({ invitation: ["create"] })
  @IdempotentRoute()
  @Post(":invitationId/resend")
  resend(
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Session() session: AppSession,
    @Request() request: ExpressRequest
  ): Promise<ICreateOrganizationInvitationResponseInput> {
    const activeOrganizationId = requireActiveOrganizationId(session);

    return this.invitationsService.resend(
      invitationId,
      activeOrganizationId,
      fromNodeHeaders(request.headers)
    );
  }

  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND)
  @ApiNoContentResponse({ description: "Invitation canceled" })
  @RequireOrganizationPermissions({ invitation: ["cancel"] })
  @Delete(":invitationId")
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Session() session: AppSession,
    @Request() request: ExpressRequest
  ) {
    const activeOrganizationId = requireActiveOrganizationId(session);

    return this.invitationsService.cancel(
      invitationId,
      activeOrganizationId,
      fromNodeHeaders(request.headers)
    );
  }
}
