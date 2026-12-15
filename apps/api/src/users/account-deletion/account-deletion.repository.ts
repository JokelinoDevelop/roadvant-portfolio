import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  accounts,
  deliveries,
  deliveryMessageReads,
  driverRequests,
  invitations,
  legalAcceptances,
  members,
  notificationEmailHours,
  notificationPreferences,
  notifications,
  organizations,
  sessions,
  users,
  verifications,
} from "@/core/database/schemas";

/** Every email code type: Better Auth's and account deletion's own. */
const EMAIL_CODE_TYPES = [
  "sign-in",
  "email-verification",
  "forget-password",
  "account-deletion",
  "organization-deletion",
];

/** The address a deleted account keeps, so its old email is free again. */
export function erasedEmail(userId: string) {
  return `deleted-${userId}@deleted.invalid`;
}

/**
 * Account deletion's reads and writes. Erasing an account is the one place
 * that removes a person's rows across slices (sessions, credentials,
 * memberships, notifications, preferences, acceptances, read markers), so the
 * full list of what deletion erases stays readable here rather than spread
 * over every slice.
 */
@Injectable()
export class AccountDeletionRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findAccount(userId: string) {
    const [account] = await this.txHost.tx
      .select({
        id: users.id,
        email: users.email,
        emailVerified: users.emailVerified,
        role: users.role,
        deletionRequestedAt: users.deletionRequestedAt,
      })
      .from(users)
      .where(eq(users.id, userId));

    return account;
  }

  /** Organizations the user owns; each needs another owner or deleting first. */
  findOwnedOrganizations(userId: string) {
    return this.txHost.tx
      .select({ name: organizations.name })
      .from(members)
      .innerJoin(organizations, eq(organizations.id, members.organizationId))
      .where(and(eq(members.userId, userId), eq(members.role, "owner")))
      .orderBy(asc(organizations.name));
  }

  /** Deliveries the user accepted, started and has not finished. */
  findDeliveriesInProgress(userId: string) {
    return this.txHost.tx
      .select({ loadNumber: deliveries.loadNumber })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(
        and(
          eq(driverRequests.matchedUserId, userId),
          eq(driverRequests.state, "accepted"),
          isNotNull(driverRequests.startedAt),
          eq(deliveries.status, "active")
        )
      )
      .orderBy(asc(deliveries.loadNumber));
  }

  /**
   * Requests deletion withdraws first: unexpired pending requests the user
   * could still decide (matched to them, or sent to their verified email) and
   * accepted requests they have not started.
   */
  findReleasableRequests(userId: string, verifiedEmail: string | null) {
    const addressedToUser = verifiedEmail
      ? or(
          eq(driverRequests.matchedUserId, userId),
          sql`lower(${driverRequests.email}) = lower(${verifiedEmail})`
        )
      : eq(driverRequests.matchedUserId, userId);

    return this.txHost.tx
      .select({ requestId: driverRequests.id, state: driverRequests.state })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(
        or(
          and(
            eq(driverRequests.state, "pending"),
            eq(deliveries.status, "awaiting_driver"),
            or(
              isNull(driverRequests.expiresAt),
              sql`${driverRequests.expiresAt} > now()`
            ),
            addressedToUser
          ),
          and(
            eq(driverRequests.state, "accepted"),
            eq(driverRequests.matchedUserId, userId),
            isNull(driverRequests.startedAt),
            eq(deliveries.status, "active")
          )
        )
      );
  }

  /**
   * Locks the account's row the way delivery commands lock a driver
   * (`DeliveryLocksRepository.lockDrivers`), and its memberships, so no
   * delivery start, acceptance or ownership change interleaves with the
   * checks and writes that follow in the same transaction.
   */
  async lockAccount(userId: string) {
    await this.txHost.tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("no key update");

    await this.txHost.tx
      .select({ id: members.id })
      .from(members)
      .where(eq(members.userId, userId))
      .for("update");
  }

  /** Marks the account as being deleted; false if it already was. */
  async markDeletionRequested(userId: string, requestedAt: Date) {
    const marked = await this.txHost.tx
      .update(users)
      .set({ deletionRequestedAt: requestedAt })
      .where(and(eq(users.id, userId), isNull(users.deletionRequestedAt)))
      .returning({ id: users.id });

    return marked.length > 0;
  }

  /**
   * Ends every way into the account: sessions (and with them push tokens),
   * sign-in credentials, memberships and invitations still waiting for it.
   */
  async revokeAccess(userId: string, email: string) {
    await this.txHost.tx.delete(sessions).where(eq(sessions.userId, userId));
    await this.txHost.tx.delete(accounts).where(eq(accounts.userId, userId));
    await this.txHost.tx.delete(members).where(eq(members.userId, userId));

    await this.txHost.tx
      .delete(invitations)
      .where(
        and(
          sql`lower(${invitations.email}) = lower(${email})`,
          eq(invitations.status, "pending")
        )
      );
  }

  /** Accounts whose deletion was asked for but not finished, oldest first. */
  async findUnfinishedDeletionIds(limit: number) {
    const rows = await this.txHost.tx
      .select({ id: users.id })
      .from(users)
      .where(and(isNotNull(users.deletionRequestedAt), isNull(users.deletedAt)))
      .orderBy(asc(users.deletionRequestedAt))
      .limit(limit);

    return rows.map((row) => row.id);
  }

  /**
   * Erases what is left of an account being deleted, keeping only its name
   * for the organizations' records. Does nothing for an account that is not
   * being deleted or is already erased, so retries are safe. Runs inside the
   * caller's transaction.
   */
  async eraseAccount(userId: string, erasedAt: Date) {
    const [account] = await this.txHost.tx
      .select({ email: users.email })
      .from(users)
      .where(
        and(
          eq(users.id, userId),
          isNotNull(users.deletionRequestedAt),
          isNull(users.deletedAt)
        )
      )
      .for("update");

    if (!account) {
      return false;
    }

    await this.revokeAccess(userId, account.email);

    await this.txHost.tx
      .delete(notifications)
      .where(eq(notifications.recipientUserId, userId));

    await this.txHost.tx
      .delete(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId));

    await this.txHost.tx
      .delete(notificationEmailHours)
      .where(eq(notificationEmailHours.userId, userId));

    await this.txHost.tx
      .delete(legalAcceptances)
      .where(eq(legalAcceptances.userId, userId));

    await this.txHost.tx
      .delete(deliveryMessageReads)
      .where(eq(deliveryMessageReads.userId, userId));

    await this.deleteVerifications(userId, account.email);

    await this.txHost.tx
      .update(users)
      .set({
        email: erasedEmail(userId),
        emailVerified: false,
        image: null,
        phoneNumber: null,
        phoneNumberVerified: false,
        deletedAt: erasedAt,
      })
      .where(eq(users.id, userId));

    return true;
  }

  /**
   * Email codes for the account's address and Better Auth tokens that name
   * the user (password reset links store the user id as their value).
   */
  private async deleteVerifications(userId: string, email: string) {
    await this.txHost.tx.delete(verifications).where(
      or(
        inArray(
          verifications.identifier,
          EMAIL_CODE_TYPES.map((type) => `${type}-otp-${email}`)
        ),
        eq(verifications.value, userId)
      )
    );
  }
}
