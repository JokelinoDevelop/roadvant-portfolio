import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { and, eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { memberCustomerAccess } from "@/core/database/schemas";

/** Members' stored customer access. No row means `teams`. */
@Injectable()
export class MemberAccessRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Locks the stored row, if any, until the caller's transaction ends. */
  async findForUpdate(organizationId: string, userId: string) {
    const [row] = await this.txHost.tx
      .select({ access: memberCustomerAccess.access })
      .from(memberCustomerAccess)
      .where(
        and(
          eq(memberCustomerAccess.organizationId, organizationId),
          eq(memberCustomerAccess.userId, userId)
        )
      )
      .limit(1)
      .for("update");

    return row?.access;
  }

  async upsert(
    organizationId: string,
    userId: string,
    access: CustomerAccess,
    updatedBy: string | null
  ) {
    await this.txHost.tx
      .insert(memberCustomerAccess)
      .values({ organizationId, userId, access, updatedBy })
      .onConflictDoUpdate({
        target: [
          memberCustomerAccess.organizationId,
          memberCustomerAccess.userId,
        ],
        set: { access, updatedBy, updatedAt: new Date() },
      });
  }
}
