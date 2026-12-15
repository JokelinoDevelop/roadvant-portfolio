import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { persist } from "./persist";
import type { TrackingDb } from "./tracking-connection";
import { progressCommands } from "./tracking-db-schema";
import type { driverProgressActions } from "./tracking-db-schema";

export type DriverProgressAction = (typeof driverProgressActions)[number];

/** One progress command subject within the account that issues it. */
export type ProgressCommandKey = {
  accountId: string;
  requestId: string;
  action: DriverProgressAction;
  /** Present for arrival and departure; delivery-level actions have none. */
  stopId: string | null;
};

function commandMatches(key: ProgressCommandKey) {
  return and(
    eq(progressCommands.accountId, key.accountId),
    eq(progressCommands.requestId, key.requestId),
    eq(progressCommands.action, key.action),
    eq(progressCommands.stopId, key.stopId ?? "")
  );
}

/**
 * Durable identities for progress commands awaiting a definitive answer. Kept
 * in device SQLite so an uncertain outcome survives an app restart.
 */
export class ProgressCommandStore {
  readonly #db: TrackingDb;

  constructor(db: TrackingDb) {
    this.#db = db;
  }

  /** The identity of the unresolved command for this subject, created on first use. */
  commandIdFor(key: ProgressCommandKey, createId: () => string, now: number) {
    return persist(() =>
      this.#db.transaction((tx) => {
        const saved = tx
          .select({ commandId: progressCommands.commandId })
          .from(progressCommands)
          .where(commandMatches(key))
          .get();

        if (saved) {
          return saved.commandId;
        }

        const commandId = z.uuid().parse(createId());

        tx.insert(progressCommands)
          .values({
            ...key,
            stopId: key.stopId ?? "",
            commandId,
            createdAt: now,
          })
          .run();

        return commandId;
      })
    );
  }

  /** This account's unresolved commands for one delivery. */
  listForRequest(accountId: string, requestId: string) {
    return persist(() =>
      this.#db
        .select({
          action: progressCommands.action,
          stopId: progressCommands.stopId,
        })
        .from(progressCommands)
        .where(
          and(
            eq(progressCommands.accountId, accountId),
            eq(progressCommands.requestId, requestId)
          )
        )
        .all()
        .map(({ action, stopId }) => ({ action, stopId: stopId || null }))
    );
  }

  /**
   * Forget whatever command is stored for a subject. Used once the server
   * shows the action applied, so a later repeat of the same action (after a
   * broker correction) gets a fresh identity instead of replaying.
   */
  forget(key: ProgressCommandKey) {
    persist(() => {
      this.#db.delete(progressCommands).where(commandMatches(key)).run();
    });
  }

  /** Forget a command once the server accepted or definitively refused it. */
  resolve(key: ProgressCommandKey, commandId: string) {
    persist(() => {
      this.#db
        .delete(progressCommands)
        .where(
          and(commandMatches(key), eq(progressCommands.commandId, commandId))
        )
        .run();
    });
  }
}
