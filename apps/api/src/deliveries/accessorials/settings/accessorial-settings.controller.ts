import { Body, Controller, Get, HttpStatus, Put } from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";

import {
  AccessorialSettingsDto,
  AccessorialSettingsResponseDto,
} from "./accessorial-settings.dto";
import type { AccessorialSettingsInput } from "./accessorial-settings.dto";
import { AccessorialSettingsRepository } from "./accessorial-settings.repository";

/**
 * The active organization's accessorial defaults. Everyone who can read
 * deliveries can read them (the review card shows the rules); changing them
 * takes `organization:update`, like the organization's other settings.
 */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("accessorial-settings")
export class AccessorialSettingsController {
  constructor(private readonly settings: AccessorialSettingsRepository) {}

  @ZodResponse({
    description: "Get the organization's detention and accessorial defaults",
    status: HttpStatus.OK,
    type: AccessorialSettingsResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get()
  get(@Session() session: AppSession): Promise<AccessorialSettingsInput> {
    return this.settings.find(requireActiveOrganizationId(session));
  }

  @ZodResponse({
    description:
      "Replace the organization's detention and accessorial defaults; existing charges keep their rules",
    status: HttpStatus.OK,
    type: AccessorialSettingsResponseDto,
  })
  @RequireOrganizationPermissions({ organization: ["update"] })
  @Put()
  save(
    @Body() body: AccessorialSettingsDto,
    @Session() session: AppSession
  ): Promise<AccessorialSettingsInput> {
    return this.settings.save(
      requireActiveOrganizationId(session),
      session.user.id,
      body
    );
  }
}
