import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";
import { and, asc, eq, inArray, lt, lte, min, sql } from "drizzle-orm";

import { persist } from "./persist";
import type { TrackingDb } from "./tracking-connection";
import { proofUploads } from "./tracking-db-schema";

export type ProofUpload = typeof proofUploads.$inferSelect;

type UploadScope = { accountId: string; requestId: string; stopId: string };

const RETRY_BASE_MS = 30_000;
const RETRY_MAX_MS = 15 * 60_000;

/** 30 s, 1 min, 2 min, … capped at 15 min: patient enough for a driver out of coverage. */
export function proofRetryDelayMs(attempts: number) {
  return Math.min(RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1), RETRY_MAX_MS);
}

const DUE_STATUSES = ["pending", "failed"] as const;

/**
 * The phone's queue of proof-of-delivery uploads, in device SQLite so captures
 * survive restarts and long stretches without signal. Each row is one file or
 * one stop's proof record. Listeners hear about every change so screens can
 * show live upload status.
 */
export class ProofUploadStore {
  readonly #db: TrackingDb;
  readonly #listeners = new Set<() => void>();

  constructor(db: TrackingDb) {
    this.#db = db;
  }

  subscribe(listener: () => void) {
    this.#listeners.add(listener);

    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Queue a captured file; `id` becomes its server id. */
  addFile(
    file: UploadScope & {
      id: string;
      fileKind: ProofFileKind;
      localUri: string;
      byteSize: number;
      /** A lumper receipt's charge as JSON; absent for other files. */
      record?: string;
    },
    now: number
  ) {
    this.#write(() => {
      this.#db
        .insert(proofUploads)
        .values({
          ...file,
          item: "file",
          nextAttemptAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });
  }

  /** Queue the stop's proof record, replacing any earlier one for that stop. */
  saveRecord(scope: UploadScope & { id: string; record: string }, now: number) {
    this.#write(() => {
      this.#db
        .insert(proofUploads)
        .values({
          ...scope,
          item: "record",
          nextAttemptAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            proofUploads.accountId,
            proofUploads.requestId,
            proofUploads.stopId,
          ],
          targetWhere: sql`${proofUploads.item} = 'record'`,
          set: {
            record: scope.record,
            status: "pending",
            attempts: 0,
            nextAttemptAt: now,
            lastError: null,
            updatedAt: now,
          },
        })
        .run();
    });
  }

  /** Everything queued for one delivery by this account, oldest first. */
  listForRequest(accountId: string, requestId: string) {
    return persist(() =>
      this.#db
        .select()
        .from(proofUploads)
        .where(
          and(
            eq(proofUploads.accountId, accountId),
            eq(proofUploads.requestId, requestId)
          )
        )
        .orderBy(asc(proofUploads.createdAt), asc(proofUploads.id))
        .all()
    );
  }

  /** Take the oldest due item for this account and mark it uploading. */
  claimNextDue(accountId: string, now: number): ProofUpload | undefined {
    return this.#write(() =>
      this.#db.transaction((tx) => {
        const due = tx
          .select()
          .from(proofUploads)
          .where(
            and(
              eq(proofUploads.accountId, accountId),
              inArray(proofUploads.status, DUE_STATUSES),
              lte(proofUploads.nextAttemptAt, now)
            )
          )
          .orderBy(asc(proofUploads.createdAt), asc(proofUploads.id))
          .limit(1)
          .get();

        if (!due) {
          return;
        }

        tx.update(proofUploads)
          .set({ status: "uploading", updatedAt: now })
          .where(eq(proofUploads.id, due.id))
          .run();

        return { ...due, status: "uploading" as const };
      })
    );
  }

  /** When this account's next queued attempt is due, or null with nothing waiting. */
  nextAttemptAt(accountId: string) {
    return persist(
      () =>
        this.#db
          .select({ at: min(proofUploads.nextAttemptAt) })
          .from(proofUploads)
          .where(
            and(
              eq(proofUploads.accountId, accountId),
              inArray(proofUploads.status, DUE_STATUSES)
            )
          )
          .get()?.at ?? null
    );
  }

  markUploaded(id: string, now: number) {
    this.#finish(id, {
      status: "uploaded",
      localUri: null,
      lastError: null,
      updatedAt: now,
    });
  }

  /** Count the attempt and schedule the next one with backoff. */
  markFailed(id: string, attempts: number, error: string, now: number) {
    this.#finish(id, {
      status: "failed",
      attempts,
      nextAttemptAt: now + proofRetryDelayMs(attempts),
      lastError: error,
      updatedAt: now,
    });
  }

  /** The server will never accept this item; it leaves the queue for good. */
  markRejected(id: string, error: string, now: number) {
    this.#finish(id, {
      status: "rejected",
      localUri: null,
      lastError: error,
      updatedAt: now,
    });
  }

  /** Attempts cut short by the app dying are retried as if never started. */
  releaseInterrupted(now: number) {
    this.#write(() => {
      this.#db
        .update(proofUploads)
        .set({ status: "pending", nextAttemptAt: now, updatedAt: now })
        .where(eq(proofUploads.status, "uploading"))
        .run();
    });
  }

  /** Forget finished items last touched before `before`. */
  pruneFinished(before: number) {
    this.#write(() => {
      this.#db
        .delete(proofUploads)
        .where(
          and(
            inArray(proofUploads.status, ["uploaded", "rejected"]),
            lt(proofUploads.updatedAt, before)
          )
        )
        .run();
    });
  }

  /**
   * Record the outcome of a claimed attempt. A record saved again while its
   * upload ran is back to `pending` with new content; the finished attempt
   * sent the old content, so it must not mark the new one done.
   */
  #finish(id: string, values: Partial<ProofUpload>) {
    this.#write(() => {
      this.#db
        .update(proofUploads)
        .set(values)
        .where(
          and(eq(proofUploads.id, id), eq(proofUploads.status, "uploading"))
        )
        .run();
    });
  }

  #write<T>(operation: () => T): T {
    const outcome = persist(operation);

    for (const listener of this.#listeners) {
      listener();
    }

    return outcome;
  }
}
