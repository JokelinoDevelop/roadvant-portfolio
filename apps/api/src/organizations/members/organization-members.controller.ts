import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
  Request,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { MembersService } from "@/members/members.service";

import {
  ListOrganizationMembersQuery,
  ListOrganizationMembersResponse,
} from "../dto/list-members.dto";
import type { IListOrganizationMembersResponseInput } from "../dto/list-members.dto";
import { RemoveMemberResponseDto } from "../dto/remove-member.dto";
import type { IRemoveMemberResponseInput } from "../dto/remove-member.dto";
import { requireActiveOrganizationId } from "../organization-session";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("organizations/members")
export class OrganizationMembersController {
  constructor(private readonly membersService: MembersService) {}

  @ZodResponse({
    description: "List the members of the active organization",
    status: HttpStatus.OK,
    type: ListOrganizationMembersResponse,
  })
  @RequireOrganizationPermissions({ member: ["read"] })
  @Get()
  list(
    @Query() query: ListOrganizationMembersQuery,
    @Session() session: AppSession
  ): Promise<IListOrganizationMembersResponseInput> {
    const activeOrganizationId = requireActiveOrganizationId(session);

    return this.membersService.listForOrganization(query, activeOrganizationId);
  }

  @ZodResponse({
    description: "Remove a member from the active organization",
    status: HttpStatus.OK,
    type: RemoveMemberResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @RequireOrganizationPermissions({ member: ["delete"] })
  @Delete(":memberId")
  remove(
    @Param("memberId", ParseUUIDPipe) memberId: string,
    @Session() session: AppSession,
    @Request() request: ExpressRequest
  ): Promise<IRemoveMemberResponseInput> {
    const activeOrganizationId = requireActiveOrganizationId(session);

    return this.membersService.removeFromOrganization(
      memberId,
      activeOrganizationId,
      fromNodeHeaders(request.headers)
    );
  }
}
