import { randomUUID } from "node:crypto";

import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger } from "@nestjs/common";

import { ConfirmationCodeService } from "@/auth/confirmation-codes/confirmation-code.service";
import type { GlobalRole } from "@/auth/global.permissions";
import { ObjectStorage } from "@/core/storage/object-storage";
import { DriverProgressService } from "@/deliveries/driver-progress/driver-progress.service";
import { DriverDecisionsService } from "@/deliveries/driver-requests/driver-decisions.service";

import { profilePicturesPrefix } from "../profile-picture/profile-picture-location";
import {
  AccountDeletionForbiddenException,
  AccountHasDeliveryInProgressException,
  AccountRequestsNotWithdrawnException,
  AccountNotDeletableException,
  AccountOwnsOrganizationException,
} from "./account-deletion.exceptions";
import { AccountDeletionQueue } from "./account-deletion.queue";
import { AccountDeletionRepository } from "./account-deletion.repository";
import type { AccountDeletionPreviewInput } from "./dto/account-deletion.dto";

type DeletableAccount = NonNullable<
  Awaited<ReturnType<AccountDeletionRepository["findAccount"]>>
>;

/**
 * Deleting a person's Roadvant account (README in this folder). Starting a
 * deletion withdraws their open requests, then in one transaction marks the
 * account and ends every way into it; a background job erases the rest.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly accounts: AccountDeletionRepository,
    private readonly codes: ConfirmationCodeService,
    private readonly queue: AccountDeletionQueue,
    private readonly decisions: DriverDecisionsService,
    private readonly progress: DriverProgressService,
    private readonly storage: ObjectStorage
  ) {}

  /** What stands in the way of deleting, and what deleting will withdraw. */
  async preview(userId: string): Promise<AccountDeletionPreviewInput> {
    const account = await this.requireDeletableAccount(userId);

    const [ownedOrganizations, deliveriesInProgress, releasable] =
      await Promise.all([
        this.accounts.findOwnedOrganizations(userId),
        this.accounts.findDeliveriesInProgress(userId),
        this.accounts.findReleasableRequests(userId, verifiedEmail(account)),
      ]);

    return {
      blockers: [
        ...ownedOrganizations.map(({ name }) => ({
          kind: "organization_owner" as const,
          organizationName: name,
        })),
        ...deliveriesInProgress.map(({ loadNumber }) => ({
          kind: "delivery_in_progress" as const,
          loadNumber,
        })),
      ],
      releasableRequestCount: releasable.length,
    };
  }

  /** Emails the code that confirms deletion. */
  async sendCode(userId: string) {
    const account = await this.requireDeletableAccount(userId);

    await this.codes.send("account-deletion", account.email);
  }

  /** The signed-in user deletes their own account with the emailed code. */
  async deleteOwnAccount(userId: string, code: string) {
    const account = await this.requireDeletableAccount(userId);

    await this.assertNothingStranded(userId);
    await this.codes.consume("account-deletion", account.email, code);
    await this.startDeletion(account);
  }

  /**
   * A platform admin deletes someone's account, under the same rules. Not
   * their own (that is the self-service flow), and only an account their role
   * may manage: admins manage users, superadmins anyone.
   */
  async deleteAccountAsAdmin(actor: AdminActor, userId: string) {
    const account = await this.requireDeletableAccount(userId);

    if (userId === actor.id || !canManageRole(actor.role, account.role)) {
      throw new AccountDeletionForbiddenException();
    }

    await this.assertNothingStranded(userId);
    await this.startDeletion(account);
  }

  /**
   * Erases an account whose deletion has started: its stored profile pictures
   * first, then its remaining personal data. Safe to run again.
   */
  async eraseAccount(userId: string) {
    const pictureKeys = await this.storage.listKeys(
      profilePicturesPrefix(userId)
    );

    await this.storage.deleteMany(pictureKeys);

    if (await this.eraseAccountData(userId)) {
      this.logger.log(`Erased account ${userId}`);
    }
  }

  @Transactional()
  private eraseAccountData(userId: string) {
    return this.accounts.eraseAccount(userId, new Date());
  }

  private async requireDeletableAccount(userId: string) {
    const account = await this.accounts.findAccount(userId);

    if (!account || account.deletionRequestedAt) {
      throw new AccountNotDeletableException();
    }

    return account;
  }

  /** Refuses while deleting would orphan an organization or strand a load. */
  private async assertNothingStranded(userId: string) {
    const [ownedOrganizations, deliveriesInProgress] = await Promise.all([
      this.accounts.findOwnedOrganizations(userId),
      this.accounts.findDeliveriesInProgress(userId),
    ]);

    if (ownedOrganizations.length > 0) {
      throw new AccountOwnsOrganizationException(
        ownedOrganizations.map(({ name }) => name)
      );
    }

    if (deliveriesInProgress.length > 0) {
      throw new AccountHasDeliveryInProgressException(
        deliveriesInProgress.map(({ loadNumber }) => loadNumber)
      );
    }
  }

  /**
   * Withdraws open requests, revokes access and queues erasure. Each request
   * is released through the delivery's own locked command (which writes the
   * activity and tells the broker), so it cannot share the account
   * transaction; a request still open at the final check stops the deletion.
   * The emailed code is used up by then, so trying again needs a new one.
   */
  private async startDeletion(account: DeletableAccount) {
    await this.releaseRequests(account);
    await this.markAndRevoke(account);
    await this.queue.enqueueErasure(account.id);
  }

  private async releaseRequests(account: DeletableAccount) {
    const releasable = await this.accounts.findReleasableRequests(
      account.id,
      verifiedEmail(account)
    );

    for (const { requestId, state } of releasable) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Each release takes the delivery's locks in turn.
        await (state === "pending"
          ? this.decisions.decline(
              account.id,
              verifiedEmail(account),
              requestId
            )
          : this.progress.cancel(account.id, requestId, {
              commandId: randomUUID(),
            }));
      } catch (error) {
        // Survived on purpose: a request that changed meanwhile may be
        // settled already. The final check refuses if it is still open.
        this.logger.warn(
          `Releasing request ${requestId} for account deletion failed`,
          error instanceof Error ? error.stack : undefined
        );
      }
    }
  }

  /**
   * Under the account's lock (the one delivery commands take for a driver),
   * marks it as being deleted and re-runs every check, so a delivery started
   * or accepted, or an ownership handed over, since the first checks either
   * waits for this or is refused afterwards (`withLockedDelivery`).
   */
  @Transactional()
  private async markAndRevoke(account: DeletableAccount) {
    await this.accounts.lockAccount(account.id);

    const marked = await this.accounts.markDeletionRequested(
      account.id,
      new Date()
    );

    if (!marked) {
      throw new AccountNotDeletableException();
    }

    await this.assertNothingStranded(account.id);

    const stillOpen = await this.accounts.findReleasableRequests(
      account.id,
      verifiedEmail(account)
    );

    if (stillOpen.length > 0) {
      throw new AccountRequestsNotWithdrawnException();
    }

    await this.accounts.revokeAccess(account.id, account.email);
  }
}

type AdminActor = { id: string; role: GlobalRole };

function canManageRole(actorRole: GlobalRole, targetRole: GlobalRole) {
  return actorRole === "superadmin" || targetRole === "user";
}

function verifiedEmail(account: DeletableAccount) {
  return account.emailVerified ? account.email : null;
}
