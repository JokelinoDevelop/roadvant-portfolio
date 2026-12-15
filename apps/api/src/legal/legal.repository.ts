import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { desc, eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { legalAcceptances } from "@/core/database/schemas";

type AcceptedVersions = { termsVersion: string; privacyVersion: string };

/** Recorded acceptances of the legal documents; it writes only `legal_acceptances`. */
@Injectable()
export class LegalRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findLatestAcceptance(userId: string) {
    const [latest] = await this.txHost.tx
      .select({
        termsVersion: legalAcceptances.termsVersion,
        privacyVersion: legalAcceptances.privacyVersion,
      })
      .from(legalAcceptances)
      .where(eq(legalAcceptances.userId, userId))
      .orderBy(desc(legalAcceptances.acceptedAt), desc(legalAcceptances.id))
      .limit(1);

    return latest;
  }

  async insertAcceptance(userId: string, versions: AcceptedVersions) {
    await this.txHost.tx
      .insert(legalAcceptances)
      .values({ userId, ...versions });
  }
}
