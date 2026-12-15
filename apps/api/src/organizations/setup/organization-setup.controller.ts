import { Controller, Get, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { requireActiveOrganizationId } from "../organization-session";
import { SetupProgressResponseDto } from "./dto/setup-progress.dto";
import type { ISetupProgressResponseInput } from "./dto/setup-progress.dto";
import { OrganizationSetupService } from "./organization-setup.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@WithCustomerScope()
@Controller("organizations/setup-guide")
export class OrganizationSetupController {
  constructor(private readonly setupService: OrganizationSetupService) {}

  @ZodResponse({
    description: "First-run setup progress of the active organization",
    status: HttpStatus.OK,
    type: SetupProgressResponseDto,
  })
  // Every role holds this permission: the guide is readable by any member.
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get()
  getProgress(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<ISetupProgressResponseInput> {
    return this.setupService.getProgress(
      requireActiveOrganizationId(session),
      scope
    );
  }

  @ZodResponse({
    description: "Hide the setup guide for the active organization",
    status: HttpStatus.OK,
    type: SetupProgressResponseDto,
  })
  @RequireOrganizationPermissions({ organization: ["update"] })
  @HttpCode(HttpStatus.OK)
  @Post("dismiss")
  dismiss(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<ISetupProgressResponseInput> {
    return this.setupService.dismissGuide(
      requireActiveOrganizationId(session),
      scope
    );
  }
}
