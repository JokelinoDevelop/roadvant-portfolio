import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";

import type { CustomerScope } from "./customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "./customer-scope/customer-scope.decorator";
import { TeamAccessResponseDto } from "./dto/team-access.dto";
import type { TeamAccessResponseInput } from "./dto/team-access.dto";
import {
  TeamActivityQueryDto,
  TeamActivityResponseDto,
} from "./dto/team-activity.dto";
import type { TeamActivityResponseInput } from "./dto/team-activity.dto";
import {
  CreateTeamDto,
  RenameTeamDto,
  TeamCustomersResponseDto,
  TeamDetailResponseDto,
  TeamListResponseDto,
  TeamResponseDto,
} from "./dto/team.dto";
import type {
  TeamCustomersResponseInput,
  TeamDetailResponseInput,
  TeamListResponseInput,
  TeamResponseInput,
} from "./dto/team.dto";
import { TeamsService } from "./teams.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("teams")
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @ZodResponse({
    description:
      "The organization's teams with member counts and the customers the viewer can see",
    status: HttpStatus.OK,
    type: TeamListResponseDto,
  })
  @RequireOrganizationPermissions({ team: ["read"] })
  @WithCustomerScope()
  @Get()
  list(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<TeamListResponseInput> {
    return this.teamsService.list(requireActiveOrganizationId(session), scope);
  }

  @ZodResponse({
    description: "Create a team",
    status: HttpStatus.CREATED,
    type: TeamResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ team: ["create"] })
  @IdempotentRoute()
  @Post()
  create(
    @Body() body: CreateTeamDto,
    @Session() session: AppSession
  ): Promise<TeamResponseInput> {
    return this.teamsService.create(
      requireActiveOrganizationId(session),
      session.user.id,
      body.name
    );
  }

  @ZodResponse({
    description: "The viewer's own customer access and teams",
    status: HttpStatus.OK,
    type: TeamAccessResponseDto,
  })
  @RequireOrganizationPermissions({ team: ["read"] })
  @WithCustomerScope()
  @Get("access")
  getAccess(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<TeamAccessResponseInput> {
    return this.teamsService.getAccess(
      requireActiveOrganizationId(session),
      session.user.id,
      scope
    );
  }

  @ZodResponse({
    description: "Team and customer access changes, newest first",
    status: HttpStatus.OK,
    type: TeamActivityResponseDto,
  })
  @RequireOrganizationPermissions({ team: ["update"] })
  @Get("activity")
  listActivity(
    @Query() query: TeamActivityQueryDto,
    @Session() session: AppSession
  ): Promise<TeamActivityResponseInput> {
    return this.teamsService.listActivity(
      requireActiveOrganizationId(session),
      query
    );
  }

  @ZodResponse({
    description: "A team and its members",
    status: HttpStatus.OK,
    type: TeamDetailResponseDto,
  })
  @RequireOrganizationPermissions({ team: ["read"] })
  @Get(":id")
  get(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<TeamDetailResponseInput> {
    return this.teamsService.get(requireActiveOrganizationId(session), id);
  }

  @ZodResponse({
    description:
      "The team's active customers the viewer can see, with their open loads",
    status: HttpStatus.OK,
    type: TeamCustomersResponseDto,
  })
  @RequireOrganizationPermissions({ team: ["read"] })
  @WithCustomerScope()
  @Get(":id/customers")
  listCustomers(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<TeamCustomersResponseInput> {
    return this.teamsService.listCustomers(
      requireActiveOrganizationId(session),
      id,
      scope
    );
  }

  @ZodResponse({
    description: "Rename a team",
    status: HttpStatus.OK,
    type: TeamResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ team: ["update"] })
  @Patch(":id")
  rename(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: RenameTeamDto,
    @Session() session: AppSession
  ): Promise<TeamResponseInput> {
    return this.teamsService.rename(
      requireActiveOrganizationId(session),
      session.user.id,
      id,
      body.name
    );
  }

  @RequireOrganizationPermissions({ team: ["delete"] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(":id")
  async delete(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<void> {
    await this.teamsService.delete(
      requireActiveOrganizationId(session),
      session.user.id,
      id
    );
  }

  @RequireOrganizationPermissions({ team: ["update"] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put(":id/members/:userId")
  async addMember(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Session() session: AppSession
  ): Promise<void> {
    await this.teamsService.addMember(
      requireActiveOrganizationId(session),
      session.user.id,
      id,
      userId
    );
  }

  @RequireOrganizationPermissions({ team: ["update"] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(":id/members/:userId")
  async removeMember(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Session() session: AppSession
  ): Promise<void> {
    await this.teamsService.removeMember(
      requireActiveOrganizationId(session),
      session.user.id,
      id,
      userId
    );
  }

  @RequireOrganizationPermissions({ team: ["update"] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put(":id/customers/:customerId")
  async addCustomer(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Session() session: AppSession
  ): Promise<void> {
    await this.teamsService.addCustomer(
      requireActiveOrganizationId(session),
      session.user.id,
      id,
      customerId
    );
  }

  @RequireOrganizationPermissions({ team: ["update"] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(":id/customers/:customerId")
  async removeCustomer(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Session() session: AppSession
  ): Promise<void> {
    await this.teamsService.removeCustomer(
      requireActiveOrganizationId(session),
      session.user.id,
      id,
      customerId
    );
  }
}
