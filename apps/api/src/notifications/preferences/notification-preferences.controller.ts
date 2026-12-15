import { Body, Controller, Get, HttpStatus, Put } from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { AllowedWhileDeletionScheduled } from "@/core/organization-lock/organization-lock.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";

import {
  NotificationPreferencesResponseDto,
  UpdateNotificationPreferencesDto,
} from "./dto/notification-preferences.dto";
import type { NotificationPreferencesResponseInput } from "./dto/notification-preferences.dto";
import { NotificationPreferencesService } from "./notification-preferences.service";

/** The signed-in user's notification choices in their active organization. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ delivery: ["read"] })
@Controller("notification-preferences")
export class NotificationPreferencesController {
  constructor(private readonly preferences: NotificationPreferencesService) {}

  @ZodResponse({
    description:
      "Which notifications the signed-in user gets in the inbox and by email",
    status: HttpStatus.OK,
    type: NotificationPreferencesResponseDto,
  })
  @Get()
  get(
    @Session() session: AppSession
  ): Promise<NotificationPreferencesResponseInput> {
    return this.preferences.get({
      organizationId: requireActiveOrganizationId(session),
      recipientUserId: session.user.id,
    });
  }

  @ZodResponse({
    description: "Save the signed-in user's choices for the given kinds",
    status: HttpStatus.OK,
    type: NotificationPreferencesResponseDto,
  })
  // Personal read state and preferences, not organization data.
  @AllowedWhileDeletionScheduled()
  @Put()
  update(
    @Body() body: UpdateNotificationPreferencesDto,
    @Session() session: AppSession
  ): Promise<NotificationPreferencesResponseInput> {
    return this.preferences.update(
      {
        organizationId: requireActiveOrganizationId(session),
        recipientUserId: session.user.id,
      },
      body
    );
  }
}
