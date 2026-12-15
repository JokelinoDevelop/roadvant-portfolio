import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { hours, minutes, Throttle } from "@nestjs/throttler";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireGlobalPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import { AccountDeletionService } from "./account-deletion.service";
import {
  AccountDeletionPreviewDto,
  DeleteAccountDto,
} from "./dto/account-deletion.dto";
import type { AccountDeletionPreviewInput } from "./dto/account-deletion.dto";

/** The signed-in user deleting their own account. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("account/deletion")
export class AccountDeletionController {
  constructor(private readonly accountDeletion: AccountDeletionService) {}

  @ZodResponse({
    description:
      "What stands in the way of deleting the signed-in account, and what deleting withdraws",
    status: HttpStatus.OK,
    type: AccountDeletionPreviewDto,
  })
  @Get()
  preview(
    @Session() session: AppSession
  ): Promise<AccountDeletionPreviewInput> {
    return this.accountDeletion.preview(session.user.id);
  }

  @ApiErrors(HttpStatus.TOO_MANY_REQUESTS)
  // Each send is an email; the `long` override is relaxed under tests.
  @Throttle({ long: { blockDuration: hours(1), limit: 5, ttl: hours(1) } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("code")
  sendCode(@Session() session: AppSession): Promise<void> {
    return this.accountDeletion.sendCode(session.user.id);
  }

  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.TOO_MANY_REQUESTS)
  @Throttle({ long: { blockDuration: minutes(15), limit: 10, ttl: hours(1) } })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post()
  deleteOwnAccount(
    @Body() body: DeleteAccountDto,
    @Session() session: AppSession
  ): Promise<void> {
    return this.accountDeletion.deleteOwnAccount(session.user.id, body.code);
  }
}

/**
 * Platform admins deleting someone's account. Replaces Better Auth's
 * `/admin/remove-user`, which hard-deletes the row (refused once the person
 * has business records) and leaves their stored files behind.
 */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("users")
export class AdminAccountDeletionController {
  constructor(private readonly accountDeletion: AccountDeletionService) {}

  @RequireGlobalPermissions({ user: ["delete"] })
  @HttpCode(HttpStatus.ACCEPTED)
  @Delete(":id")
  deleteAccount(
    @Param("id", ParseUUIDPipe) userId: string,
    @Session() session: AppSession
  ): Promise<void> {
    return this.accountDeletion.deleteAccountAsAdmin(session.user, userId);
  }
}
