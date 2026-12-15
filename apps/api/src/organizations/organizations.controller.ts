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
  Query,
} from "@nestjs/common";
import { ApiNoContentResponse } from "@nestjs/swagger";
import { hours, Throttle } from "@nestjs/throttler";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireGlobalPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";

import {
  CreateOrganizationDto,
  CreateOrganizationResponseDto,
} from "./dto/create-organization.dto";
import type { ICreateOrganizationResponseInput } from "./dto/create-organization.dto";
import { CreateOwnOrganizationDto } from "./dto/create-own-organization.dto";
import {
  FindAllOrganizationsQueryDto,
  FindAllOrganizationsResponseDto,
} from "./dto/find-all-organizations.dto";
import type { IFindAllOrganizationsResponseInput } from "./dto/find-all-organizations.dto";
import { OrganizationDetailResponseDto } from "./dto/find-organization.dto";
import type { IOrganizationDetailResponseInput } from "./dto/find-organization.dto";
import {
  UpdateOrganizationDto,
  UpdateOrganizationResponseDto,
} from "./dto/update-organization.dto";
import type { IUpdateOrganizationResponseInput } from "./dto/update-organization.dto";
import { OrganizationsService } from "./organizations.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("organizations")
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @ZodResponse({
    description: "Find all organizations",
    status: HttpStatus.OK,
    type: FindAllOrganizationsResponseDto,
  })
  @RequireGlobalPermissions({ organization: ["list"] })
  @Get()
  findAll(
    @Query() query: FindAllOrganizationsQueryDto
  ): Promise<IFindAllOrganizationsResponseInput> {
    return this.organizationsService.findAll(query);
  }

  @ZodResponse({
    description: "Find one organization with its members and activity",
    status: HttpStatus.OK,
    type: OrganizationDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @RequireGlobalPermissions({ organization: ["list"], membership: ["list"] })
  // A second segment keeps it clear of the sub-resources' own one-segment GETs
  // (`/organizations/members`, `/organizations/export`, …).
  @Get(":id/overview")
  findOverview(
    @Param("id", ParseUUIDPipe) id: string
  ): Promise<IOrganizationDetailResponseInput> {
    return this.organizationsService.findDetail(id);
  }

  @ZodResponse({
    description: "Create a new organization",
    status: HttpStatus.CREATED,
    type: CreateOrganizationResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireGlobalPermissions({ organization: ["create"] })
  @IdempotentRoute()
  @Post()
  create(
    @Body() body: CreateOrganizationDto
  ): Promise<ICreateOrganizationResponseInput> {
    return this.organizationsService.create(body);
  }

  /**
   * Open to every signed-in user, so it carries no permission decorator: the
   * service allows it only while the caller belongs to no organization and has
   * verified their email address (403 otherwise).
   */
  @ZodResponse({
    description: "Create the signed-in user's first organization",
    status: HttpStatus.CREATED,
    type: CreateOrganizationResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.TOO_MANY_REQUESTS)
  // Opening an organization happens once per company. The override targets
  // the `long` throttler, which the relaxed test configuration does not have.
  @Throttle({ long: { blockDuration: hours(1), limit: 5, ttl: hours(1) } })
  @IdempotentRoute()
  @Post("own")
  createOwn(
    @Session() session: AppSession,
    @Body() body: CreateOwnOrganizationDto
  ): Promise<ICreateOrganizationResponseInput> {
    return this.organizationsService.createOwn(session.user, body);
  }

  @ZodResponse({
    description: "Update an organization and, optionally, transfer ownership",
    status: HttpStatus.OK,
    type: UpdateOrganizationResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireGlobalPermissions({ organization: ["update"] })
  @Patch(":id")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateOrganizationDto
  ): Promise<IUpdateOrganizationResponseInput> {
    return this.organizationsService.update(id, body);
  }

  @RequireGlobalPermissions({ organization: ["delete"] })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @ApiNoContentResponse({ description: "Organization deleted" })
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.organizationsService.remove(id);
  }
}
