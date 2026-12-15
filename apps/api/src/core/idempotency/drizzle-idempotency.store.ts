import { createHash } from "node:crypto";

import { Injectable, Logger } from "@nestjs/common";
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { IdempotencyStorage } from "@nestjs/idempotency";
import type {
  IdempotencyAcquireResult,
  IdempotencyStore,
  IdempotencyStoredPayload,
} from "@nestjs/idempotency";
import { and, eq, gt, lte } from "drizzle-orm";

import { InjectDb } from "@/core/database/database.provider";
import type { DatabaseService } from "@/core/database/database.provider";
import { idempotencyKeys } from "@/core/database/schemas";

/** How often expired rows are deleted. */
const SWEEP_INTERVAL_MS = 60 * 60_000;

/** A row that expires between the failed claim and the read is claimed again. */
const MAX_ACQUIRE_ATTEMPTS = 3;

function hashKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

function expiresIn(ms: number) {
  return new Date(Date.now() + ms);
}

/**
 * Idempotency records in PostgreSQL, shared by every API instance. Each
 * method is one statement, so claiming a key and every owner check are
 * atomic. Runs on the plain connection, never inside a request's
 * transaction: a lock must be visible to a concurrent retry at once.
 */
@Injectable()
export class DrizzleIdempotencyStore
  implements IdempotencyStore, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DrizzleIdempotencyStore.name);

  private sweepTimer: NodeJS.Timeout | undefined;

  constructor(
    @InjectDb() private readonly db: DatabaseService,
    storage: IdempotencyStorage
  ) {
    storage.registerSource(this);
  }

  onModuleInit() {
    // A timer, not a job scheduler, on purpose: the sweep is a cheap delete of
    // expired rows, safe to run on every instance in any process role.
    this.sweepTimer = setInterval(() => {
      void this.sweepSafely();
    }, SWEEP_INTERVAL_MS);

    this.sweepTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.sweepTimer);
  }

  async acquire(
    key: string,
    owner: string,
    fingerprint: string,
    lockTtl: number
  ): Promise<IdempotencyAcquireResult> {
    for (let attempt = 0; attempt < MAX_ACQUIRE_ATTEMPTS; attempt += 1) {
      const now = new Date();

      // Inserts a free key or takes over an expired row; the conflict branch
      // re-checks the expiry on the latest row, so one concurrent caller wins.
      // oxlint-disable-next-line eslint/no-await-in-loop -- Retried only after a row expired mid-call.
      const claimed = await this.db
        .insert(idempotencyKeys)
        .values({
          keyHash: hashKey(key),
          key,
          owner,
          fingerprint,
          response: null,
          expiresAt: expiresIn(lockTtl),
        })
        .onConflictDoUpdate({
          target: idempotencyKeys.keyHash,
          set: {
            owner,
            fingerprint,
            response: null,
            expiresAt: expiresIn(lockTtl),
          },
          setWhere: lte(idempotencyKeys.expiresAt, now),
        })
        .returning({ keyHash: idempotencyKeys.keyHash });

      if (claimed.length > 0) {
        return { state: "acquired" };
      }

      // oxlint-disable-next-line eslint/no-await-in-loop -- Retried only after a row expired mid-call.
      const [existing] = await this.db
        .select({
          owner: idempotencyKeys.owner,
          fingerprint: idempotencyKeys.fingerprint,
          response: idempotencyKeys.response,
        })
        .from(idempotencyKeys)
        .where(
          and(this.matches(key), gt(idempotencyKeys.expiresAt, new Date()))
        );

      if (existing?.owner !== null && existing?.owner !== undefined) {
        return { state: "in-flight", fingerprint: existing.fingerprint };
      }

      if (existing?.response) {
        return {
          state: "completed",
          fingerprint: existing.fingerprint,
          // SAFETY: Only complete() writes this column, from the package's
          // JSON-safe payload.
          response: JSON.parse(existing.response) as IdempotencyStoredPayload,
        };
      }
    }

    throw new Error(`Could not claim idempotency key after retries`);
  }

  async complete(
    key: string,
    owner: string,
    response: IdempotencyStoredPayload,
    ttl: number
  ) {
    const updated = await this.db
      .update(idempotencyKeys)
      .set({
        owner: null,
        response: JSON.stringify(response),
        expiresAt: expiresIn(ttl),
      })
      .where(this.liveLock(key, owner))
      .returning({ keyHash: idempotencyKeys.keyHash });

    return updated.length > 0;
  }

  async release(key: string, owner: string) {
    const deleted = await this.db
      .delete(idempotencyKeys)
      .where(this.liveLock(key, owner))
      .returning({ keyHash: idempotencyKeys.keyHash });

    return deleted.length > 0;
  }

  async extend(key: string, owner: string, lockTtl: number) {
    const updated = await this.db
      .update(idempotencyKeys)
      .set({ expiresAt: expiresIn(lockTtl) })
      .where(this.liveLock(key, owner))
      .returning({ keyHash: idempotencyKeys.keyHash });

    return updated.length > 0;
  }

  /** Deletes rows that have expired; they already read as missing. */
  async sweep() {
    await this.db
      .delete(idempotencyKeys)
      .where(lte(idempotencyKeys.expiresAt, new Date()));
  }

  private async sweepSafely() {
    try {
      await this.sweep();
    } catch (error) {
      // Survived on purpose: expired rows are ignored until the next sweep.
      this.logger.warn(
        "Idempotency key sweep failed",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /** The row for exactly `key`: found by its hash, then compared in full. */
  private matches(key: string) {
    return and(
      eq(idempotencyKeys.keyHash, hashKey(key)),
      eq(idempotencyKeys.key, key)
    );
  }

  /** `owner` still holds an unexpired lock on `key`. */
  private liveLock(key: string, owner: string) {
    return and(
      this.matches(key),
      eq(idempotencyKeys.owner, owner),
      gt(idempotencyKeys.expiresAt, new Date())
    );
  }
}
