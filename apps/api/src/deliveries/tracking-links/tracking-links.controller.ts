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
} from "@nestjs/common";
import { ApiNoContentResponse } from "@nestjs/swagger";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import {
  CreateTrackingLinkDto,
  CreatedTrackingLinkResponseDto,
  TrackingLinkListResponseDto,
} from "./dto/tracking-link.dto";
import type {
  CreatedTrackingLink,
  TrackingLinkSummary,
} from "./dto/tracking-link.dto";
import { TrackingLinksService } from "./tracking-links.service";

@ApiErrors(
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ delivery: ["update"] })
@RequireDeliveryInScope("deliveryId")
@Controller("deliveries/:deliveryId/tracking-links")
export class TrackingLinksController {
  constructor(private readonly trackingLinks: TrackingLinksService) {}

  @ZodResponse({
    description: "Create a public tracking link, optionally emailing it",
    status: HttpStatus.CREATED,
    type: CreatedTrackingLinkResponseDto,
  })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT)
  // Not idempotent on purpose: the response carries the link's bearer URL,
  // which is shown once and must never be stored (only its hash is).
  @Post()
  create(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Body() body: CreateTrackingLinkDto,
    @Session() session: AppSession
  ): Promise<CreatedTrackingLink> {
    return this.trackingLinks.create(
      requireActiveOrganizationId(session),
      deliveryId,
      session.user.id,
      body
    );
  }

  @ZodResponse({
    description: "List a delivery's working tracking links (never their URLs)",
    status: HttpStatus.OK,
    type: TrackingLinkListResponseDto,
  })
  @Get()
  async list(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession
  ): Promise<{ data: TrackingLinkSummary[] }> {
    return {
      data: await this.trackingLinks.list(
        requireActiveOrganizationId(session),
        deliveryId
      ),
    };
  }

  @ApiNoContentResponse({ description: "The link no longer works" })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(":linkId")
  revoke(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("linkId", ParseUUIDPipe) linkId: string,
    @Session() session: AppSession
  ): Promise<void> {
    return this.trackingLinks.revoke(
      requireActiveOrganizationId(session),
      deliveryId,
      linkId,
      session.user.id
    );
  }
}
