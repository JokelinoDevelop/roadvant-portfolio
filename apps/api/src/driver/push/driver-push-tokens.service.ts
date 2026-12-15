import { Injectable } from "@nestjs/common";

import { DriverPushTokensRepository } from "./driver-push-tokens.repository";
import type { RegisterPushToken } from "./dto/push-token.dto";

/** The phones a user receives push notifications on. */
@Injectable()
export class DriverPushTokensService {
  constructor(private readonly tokens: DriverPushTokensRepository) {}

  /**
   * Registers or refreshes this phone for the signed-in session. A token held
   * by another session moves here, and ending this session deletes it, so a
   * shared phone only gets the signed-in user's pushes.
   */
  async register(
    owner: { userId: string; sessionId: string },
    { token, platform }: RegisterPushToken
  ) {
    await this.tokens.upsert(owner, token, platform, new Date());
  }

  /** Tokens to push to: the user's phones whose session is still live. */
  tokensFor(userId: string) {
    return this.tokens.findLiveForUser(userId);
  }

  /** Forgets tokens the push service reports as no longer registered. */
  async removeUnregistered(tokenIds: string[]) {
    await this.tokens.deleteByIds(tokenIds);
  }
}
