import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { users } from "@/core/database/schemas";

@Injectable()
export class ProfilePictureRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findImage(userId: string) {
    const [user] = await this.txHost.tx
      .select({ image: users.image })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return user;
  }

  /** Lock the user's row for the surrounding transaction and read their picture. */
  async lockUser(userId: string) {
    const [user] = await this.txHost.tx
      .select({ image: users.image })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");

    return user;
  }

  async updateImage(userId: string, image: string | null) {
    const [user] = await this.txHost.tx
      .update(users)
      .set({ image })
      .where(eq(users.id, userId))
      .returning({ id: users.id });

    return user;
  }
}
