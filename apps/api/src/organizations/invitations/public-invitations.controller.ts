import {
  Controller,
  Get,
  Header,
  HttpStatus,
  Param,
  ParseUUIDPipe,
} from "@nestjs/common";
import { Throttle, minutes } from "@nestjs/throttler";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import { PublicInvitationResponseDto } from "../dto/public-invitation.dto";
import type { IPublicInvitationResponseInput } from "../dto/public-invitation.dto";
import { OrganizationInvitationsService } from "./organization-invitations.service";

/** Per client address; the invitation page asks once per visit. */
export const PUBLIC_INVITATION_RATE_LIMIT = 20;

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.NOT_FOUND,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@AllowAnonymous()
@Controller("public/invitations")
export class PublicInvitationsController {
  constructor(
    private readonly invitationsService: OrganizationInvitationsService
  ) {}

  @ZodResponse({
    description:
      "Who a pending invitation is from and for, for the signed-out invitation page",
    status: HttpStatus.OK,
    type: PublicInvitationResponseDto,
  })
  @Header("Cache-Control", "no-store")
  @Header("X-Robots-Tag", "noindex, nofollow")
  @Throttle({
    short: {
      blockDuration: minutes(1),
      limit: PUBLIC_INVITATION_RATE_LIMIT,
      ttl: minutes(1),
    },
  })
  @Get(":invitationId")
  get(
    @Param("invitationId", ParseUUIDPipe) invitationId: string
  ): Promise<IPublicInvitationResponseInput> {
    return this.invitationsService.findPublicSummary(invitationId);
  }
}
