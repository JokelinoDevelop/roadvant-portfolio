import {
  Body,
  Controller,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";

import {
  MemberAccessResponseDto,
  SetMemberAccessDto,
} from "../dto/member-access.dto";
import type { MemberAccessResponseInput } from "../dto/member-access.dto";
import { MemberAccessService } from "./member-access.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("organizations/members")
export class MemberAccessController {
  constructor(private readonly memberAccess: MemberAccessService) {}

  @ZodResponse({
    description:
      "Set which customers a member sees: all of them, or only their teams'",
    status: HttpStatus.OK,
    type: MemberAccessResponseDto,
  })
  @RequireOrganizationPermissions({ team: ["update"] })
  @Put(":userId/customer-access")
  setCustomerAccess(
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() body: SetMemberAccessDto,
    @Session() session: AppSession
  ): Promise<MemberAccessResponseInput> {
    return this.memberAccess.set(
      requireActiveOrganizationId(session),
      session.user.id,
      userId,
      body.access
    );
  }
}
