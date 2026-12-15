import { drizzle } from "drizzle-orm/expo-sqlite";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import { openDatabaseSync } from "expo-sqlite";

import { TrackingStorageError } from "../tracking.exceptions";
import { CheckInPromptStore } from "./check-in-prompt-store";
import migrations from "./drizzle/migrations";
import { ProgressCommandStore } from "./progress-command-store";
import { ProofUploadStore } from "./proof-upload-store";
import { ProximityStore } from "./proximity-store";
import { TRACKING_CONNECTION_PRAGMAS } from "./tracking-connection";
import { TrackingStore } from "./tracking-store";
import { TrackingSyncQueue } from "./tracking-sync-queue";

// Holds every account's tracking rows; each session row carries its owning account ID.
const TRACKING_DATABASE_NAME = "roadvant-tracking.db";

type TrackingDatabase = {
  store: TrackingStore;
  syncQueue: TrackingSyncQueue;
  progressCommands: ProgressCommandStore;
  proofUploads: ProofUploadStore;
  proximity: ProximityStore;
  checkInPrompt: CheckInPromptStore;
};

let openingDatabase: Promise<TrackingDatabase> | null = null;

export async function trackingStore() {
  const { store } = await trackingDatabase();

  return store;
}

export async function trackingSyncQueue() {
  const { syncQueue } = await trackingDatabase();

  return syncQueue;
}

/** Driver progress command identities share the device database and its migrations. */
export async function progressCommandStore() {
  const { progressCommands } = await trackingDatabase();

  return progressCommands;
}

/** The proof-of-delivery upload queue shares the device database and its migrations. */
export async function proofUploadStore() {
  const { proofUploads } = await trackingDatabase();

  return proofUploads;
}

/** Region-event state and the automatic-start choice share the device database. */
export async function proximityStore() {
  const { proximity } = await trackingDatabase();

  return proximity;
}

/** The check-in reminder the background task reads shares the device database. */
export async function checkInPromptStore() {
  const { checkInPrompt } = await trackingDatabase();

  return checkInPrompt;
}

/**
 * One migrated connection per JS runtime, shared by the background task and
 * foreground actions. A failed open is not cached, so the next caller retries.
 */
async function trackingDatabase() {
  openingDatabase ??= openTrackingDatabase();

  try {
    return await openingDatabase;
  } catch (error) {
    openingDatabase = null;

    throw error;
  }
}

async function openTrackingDatabase() {
  try {
    const client = openDatabaseSync(TRACKING_DATABASE_NAME);

    client.execSync(TRACKING_CONNECTION_PRAGMAS);

    const db = drizzle(client);

    await migrate(db, migrations);

    return {
      store: new TrackingStore(db),
      syncQueue: new TrackingSyncQueue(db),
      progressCommands: new ProgressCommandStore(db),
      proofUploads: new ProofUploadStore(db),
      proximity: new ProximityStore(db),
      checkInPrompt: new CheckInPromptStore(db),
    };
  } catch (error) {
    throw new TrackingStorageError(error);
  }
}
