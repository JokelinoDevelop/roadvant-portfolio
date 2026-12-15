import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";

import { DeliveryLocksRepository } from "./delivery-locks.repository";
import {
  DeliveryAssignmentChangedException,
  DeliveryOutermostTransactionRequiredError,
  DriverAccountDeletedException,
} from "./delivery.exceptions";

class DriverSnapshotChangedError extends Error {
  constructor() {
    super("Affected drivers changed while locking the delivery");
    this.name = "DriverSnapshotChangedError";
  }
}

const normalizeDriverIds = (ids: string[]) =>
  [...new Set(ids.map((id) => id.toLowerCase()))].toSorted();

@Injectable()
export class DeliveryTransactionsService {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>,
    private readonly locks: DeliveryLocksRepository,
    private readonly organizationLock: OrganizationLockService
  ) {}

  /**
   * Run a delivery mutation with driver-first locks and a stable driver snapshot.
   * Owns the outer transaction so stale snapshots release every lock before
   * retrying (at most three attempts). Keep external effects outside `work`.
   */
  async withLockedDelivery<T>(
    deliveryId: string,
    additionalDriverIds: string[],
    work: () => Promise<T>
  ): Promise<T> {
    if (this.txHost.isTransactionActive()) {
      throw new DeliveryOutermostTransactionRequiredError();
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Release the stale transaction before retrying its lock acquisition.
        return await this.txHost.withTransaction(async () => {
          await this.lockStableDeliverySnapshot(
            deliveryId,
            additionalDriverIds
          );

          return work();
        });
      } catch (error) {
        if (!(error instanceof DriverSnapshotChangedError)) {
          throw error;
        }
      }
    }

    throw new DeliveryAssignmentChangedException();
  }

  /** Acquire locks in order, then detect reassignment while waiting for them. */
  private async lockStableDeliverySnapshot(
    deliveryId: string,
    additionalDriverIds: string[]
  ): Promise<void> {
    const driverIdsBeforeLock = normalizeDriverIds([
      ...additionalDriverIds,
      ...(await this.locks.findAffectedDriverIds(deliveryId)),
    ]);

    const lockedDrivers = await this.locks.lockDrivers(driverIdsBeforeLock);

    // A driver acting (or being assigned) while their account is deleted
    // would strand the load; account deletion checks under this same lock.
    if (
      lockedDrivers.some(
        (driver) =>
          driver.deletionRequestedAt !== null &&
          additionalDriverIds.includes(driver.id)
      )
    ) {
      throw new DriverAccountDeletedException();
    }

    const delivery = await this.locks.lockDelivery(deliveryId);

    // No delivery writes, drivers' and tracking included, while the
    // organization is scheduled for deletion.
    if (delivery) {
      await this.organizationLock.assertWritable(delivery.organizationId);
    }

    await this.locks.lockAssignmentsAndSessions(deliveryId);

    const driverIdsAfterLock = normalizeDriverIds([
      ...additionalDriverIds,
      ...(await this.locks.findAffectedDriverIds(deliveryId)),
    ]);

    if (
      driverIdsBeforeLock.length !== driverIdsAfterLock.length ||
      driverIdsBeforeLock.some(
        (driverId, index) => driverId !== driverIdsAfterLock[index]
      )
    ) {
      throw new DriverSnapshotChangedError();
    }
  }
}
