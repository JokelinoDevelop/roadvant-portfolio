import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, gt, inArray, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { pushTokens, sessions } from "@/core/database/schemas";

/** Every query of the push token slice; it writes only `push_tokens`. */
@Injectable()
export class DriverPushTokensRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Inserts the token, or moves it to this session if another held it. */
  async upsert(
    owner: { userId: string; sessionId: string },
    token: string,
    platform: "ios" | "android",
    seenAt: Date
  ) {
    await this.txHost.tx
      .insert(pushTokens)
      .values({ ...owner, token, platform, lastSeenAt: seenAt })
      .onConflictDoUpdate({
        target: pushTokens.token,
        set: { ...owner, platform, lastSeenAt: seenAt },
      });
  }

  /** The user's tokens whose session is still live; an expired one is skipped. */
  findLiveForUser(userId: string) {
    return this.txHost.tx
      .select({ id: pushTokens.id, token: pushTokens.token })
      .from(pushTokens)
      .innerJoin(sessions, eq(sessions.id, pushTokens.sessionId))
      .where(
        and(eq(pushTokens.userId, userId), gt(sessions.expiresAt, sql`now()`))
      );
  }

  async deleteByIds(ids: string[]) {
    if (ids.length === 0) {
      return;
    }

    await this.txHost.tx.delete(pushTokens).where(inArray(pushTokens.id, ids));
  }
}
