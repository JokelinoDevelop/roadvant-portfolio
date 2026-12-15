import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { verifications } from "@/core/database/schemas";

/** What an emailed confirmation code confirms. */
export const CONFIRMATION_PURPOSES = [
  "account-deletion",
  "organization-deletion",
] as const;

export type ConfirmationPurpose = (typeof CONFIRMATION_PURPOSES)[number];

/**
 * Stored like Better Auth's email OTPs (`<purpose>-otp-<email>` with value
 * `<code>:<attempts>`), so the shared auth email queue and template send them.
 */
function identifierFor(purpose: ConfirmationPurpose, email: string) {
  return `${purpose}-otp-${email}`;
}

@Injectable()
export class ConfirmationCodesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Replaces any earlier code for this purpose and email. */
  async replace(
    purpose: ConfirmationPurpose,
    email: string,
    code: string,
    expiresAt: Date
  ) {
    const identifier = identifierFor(purpose, email);

    await this.txHost.tx
      .delete(verifications)
      .where(eq(verifications.identifier, identifier));

    await this.txHost.tx
      .insert(verifications)
      .values({ identifier, value: `${code}:0`, expiresAt });
  }

  async findLatest(purpose: ConfirmationPurpose, email: string) {
    const [code] = await this.txHost.tx
      .select({
        id: verifications.id,
        value: verifications.value,
        expiresAt: verifications.expiresAt,
      })
      .from(verifications)
      .where(eq(verifications.identifier, identifierFor(purpose, email)))
      .orderBy(desc(verifications.createdAt))
      .limit(1);

    return code;
  }

  /**
   * Records a wrong guess, only if no other request changed the code since it
   * was read; false means a concurrent guess got there first.
   */
  async recordWrongGuess(id: string, readValue: string, nextValue: string) {
    const updated = await this.txHost.tx
      .update(verifications)
      .set({ value: nextValue })
      .where(and(eq(verifications.id, id), eq(verifications.value, readValue)))
      .returning({ id: verifications.id });

    return updated.length > 0;
  }

  /** Uses the code up, once: false if a concurrent request already did. */
  async consume(id: string, readValue: string) {
    const consumed = await this.txHost.tx
      .delete(verifications)
      .where(and(eq(verifications.id, id), eq(verifications.value, readValue)))
      .returning({ id: verifications.id });

    return consumed.length > 0;
  }
}
