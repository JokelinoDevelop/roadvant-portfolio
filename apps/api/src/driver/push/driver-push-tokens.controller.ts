import { Body, Controller, HttpCode, HttpStatus, Put } from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import { DriverPushTokensService } from "./driver-push-tokens.service";
import { RegisterPushTokenDto } from "./dto/push-token.dto";

/** The signed-in user's phones for push notifications. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver/push-tokens")
export class DriverPushTokensController {
  constructor(private readonly tokens: DriverPushTokensService) {}

  /**
   * Registers or refreshes this phone's push token for the current session.
   * Signing out ends the session, which removes the token.
   */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put()
  async register(
    @Body() body: RegisterPushTokenDto,
    @Session() session: AppSession
  ): Promise<void> {
    await this.tokens.register(
      { userId: session.user.id, sessionId: session.session.id },
      body
    );
  }
}
