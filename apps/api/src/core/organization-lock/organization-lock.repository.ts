import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { organizations } from "@/core/database/schemas";

/** Reads whether an organization is locked for deletion. */
@Injectable()
export class OrganizationLockRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * The organization's deletion request. Inside a transaction the row is
   * share-locked, so a deletion being scheduled at the same moment finishes
   * first and is seen.
   */
  async findDeletionRequestedAt(organizationId: string) {
    const query = this.txHost.tx
      .select({ deletionRequestedAt: organizations.deletionRequestedAt })
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    const [organization] = await (this.txHost.isTransactionActive()
      ? query.for("share")
      : query);

    return organization?.deletionRequestedAt ?? null;
  }
}
