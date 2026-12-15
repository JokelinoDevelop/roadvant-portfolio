import { TransactionHost } from "@nestjs-cls/transactional";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { invitations, verifications } from "@/core/database/schemas/auth.table";

@Injectable()
export class AuthEmailRepository {
  constructor(
    @Inject(TransactionHost)
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findOtpExpiry(to: string, otp: string, verificationType: string) {
    const [verification] = await this.txHost.tx
      .select({
        expiresAt: verifications.expiresAt,
        value: verifications.value,
      })
      .from(verifications)
      .where(eq(verifications.identifier, `${verificationType}-otp-${to}`))
      .orderBy(desc(verifications.createdAt))
      .limit(1);

    if (!verification) {
      return;
    }

    const separator = verification.value.lastIndexOf(":");

    if (separator === -1 || verification.value.slice(0, separator) !== otp) {
      return;
    }

    return { expiresAt: verification.expiresAt };
  }

  /** The invitation's expiry while it can still be accepted. */
  async findPendingInvitationExpiry(invitationId: string) {
    const [invitation] = await this.txHost.tx
      .select({ expiresAt: invitations.expiresAt })
      .from(invitations)
      .where(
        and(eq(invitations.id, invitationId), eq(invitations.status, "pending"))
      )
      .limit(1);

    return invitation;
  }

  async findResetPasswordExpiry(token: string) {
    const [verification] = await this.txHost.tx
      .select({ expiresAt: verifications.expiresAt })
      .from(verifications)
      .where(eq(verifications.identifier, `reset-password:${token}`))
      .limit(1);

    return verification;
  }
}
