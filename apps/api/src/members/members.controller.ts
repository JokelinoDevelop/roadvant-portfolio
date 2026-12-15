import { Controller, Get, HttpStatus, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";

import { RequireGlobalPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import {
  FindAllMembersQueryDto,
  FindAllMembersResponseDto,
} from "./dto/find-all-members.dto";
import { MembersService } from "./members.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("members")
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @ZodResponse({
    description: "All memberships",
    status: HttpStatus.OK,
    type: FindAllMembersResponseDto,
  })
  @RequireGlobalPermissions({ membership: ["list"] })
  @Get()
  findAll(@Query() query: FindAllMembersQueryDto) {
    return this.membersService.findAll(query);
  }
}
