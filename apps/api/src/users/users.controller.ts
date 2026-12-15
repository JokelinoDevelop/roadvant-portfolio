import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireGlobalPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import {
  CountUsersQueryDto,
  CountUsersResponseDto,
} from "./dto/count-users.dto";
import { CreateUserDto } from "./dto/create-user.dto";
import {
  FindAllUsersQueryDto,
  FindAllUsersResponseDto,
} from "./dto/find-all-users.dto";
import type { IFindAllUsersResponseInput } from "./dto/find-all-users.dto";
import { FindUserResponseDto } from "./dto/find-user.dto";
import type { IFindUserResponseInput } from "./dto/find-user.dto";
import { FindLoggedInUserOrganizationsResponseDto } from "./dto/me-organizations.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { UsersOrganizationsService } from "./users-organizations.service";
import { toUpdateUserResponse } from "./users.mappers";
import { UsersService } from "./users.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("users")
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly usersOrganizationsService: UsersOrganizationsService
  ) {}

  @ZodResponse({
    description: "Find all users",
    status: HttpStatus.OK,
    type: FindAllUsersResponseDto,
  })
  @RequireGlobalPermissions({ user: ["list"] })
  @Get()
  findAll(
    @Query() query: FindAllUsersQueryDto,
    @Session() session: AppSession
  ): Promise<IFindAllUsersResponseInput> {
    return this.usersService.findAll(query, {
      loggedUserId: session.user.id,
      loggedUserRole: session.user.role,
    });
  }

  @ZodResponse({
    description: "Count the directory's users by group",
    status: HttpStatus.OK,
    type: CountUsersResponseDto,
  })
  @RequireGlobalPermissions({ user: ["list"] })
  @Get("counts")
  countByGroup(
    @Query() query: CountUsersQueryDto,
    @Session() session: AppSession
  ) {
    return this.usersService.countByGroup(query, {
      loggedUserId: session.user.id,
      loggedUserRole: session.user.role,
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireGlobalPermissions({ user: ["create"] })
  async createUser(
    @Body() body: CreateUserDto,
    @Session() session: AppSession
  ) {
    await this.usersService.create(body, session);
  }

  @ZodResponse({
    description: "Update a user",
    status: HttpStatus.OK,
    type: UpdateUserDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @Patch(":id")
  @RequireGlobalPermissions({ user: ["update", "set-role"] })
  async updateUserById(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateUserDto,
    @Session() session: AppSession
  ) {
    const user = await this.usersService.updateById(id, body, {
      userId: session.user.id,
      userRole: session.user.role,
    });

    return toUpdateUserResponse(user);
  }

  @ZodResponse({
    description: "Get organizations of the logged-in user",
    status: HttpStatus.OK,
    type: FindLoggedInUserOrganizationsResponseDto,
  })
  @Get("me/organizations")
  getLoggedInUserOrganizations(@Session() session: AppSession) {
    return this.usersOrganizationsService.getUserOrganizations(session.user.id);
  }

  // Declared after the fixed paths above so `counts` and `me` match first.
  @ZodResponse({
    description: "Find one user in the directory",
    status: HttpStatus.OK,
    type: FindUserResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @RequireGlobalPermissions({ user: ["list"] })
  @Get(":id")
  findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<IFindUserResponseInput> {
    return this.usersService.findOneInDirectory(id, {
      loggedUserId: session.user.id,
      loggedUserRole: session.user.role,
    });
  }
}
