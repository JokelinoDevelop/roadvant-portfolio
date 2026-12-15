import { eq } from "drizzle-orm";
import { z } from "zod";

import { persist } from "./persist";
import type { TrackingDb } from "./tracking-connection";
import { trackingMetadata } from "./tracking-db-schema";

const CHECK_IN_PROMPT_KEY = "checkInPrompt";

const checkInPromptSchema = z.object({
  accountId: z.string(),
  requestId: z.uuid(),
  checkInId: z.uuid(),
  /** Unanswered by then, the check-in has expired and needs no reminder. */
  expiresAt: z.number().int(),
  /** The latest fixes the background task saw, so motion spans its batches. */
  recentFixes: z
    .array(
      z.object({
        timestamp: z.number(),
        latitude: z.number(),
        longitude: z.number(),
        speed: z.number().nullable(),
      })
    )
    .default([]),
});

/** A check-in the driver saw while moving, waiting to be prompted for once they stop. */
export type CheckInPrompt = z.infer<typeof checkInPromptSchema>;

/** A prompt as the screen leaves it, before the background task has seen fixes. */
export type NewCheckInPrompt = z.input<typeof checkInPromptSchema>;

/**
 * The one check-in the background location task reminds the driver about
 * when the phone stops (often in a headless launch, without React). Kept in
 * the device-wide metadata table; an unreadable value counts as none.
 */
export class CheckInPromptStore {
  readonly #db: TrackingDb;

  constructor(db: TrackingDb) {
    this.#db = db;
  }

  pending(): CheckInPrompt | null {
    const value = persist(
      () =>
        this.#db
          .select({ value: trackingMetadata.value })
          .from(trackingMetadata)
          .where(eq(trackingMetadata.key, CHECK_IN_PROMPT_KEY))
          .get()?.value ?? null
    );

    if (value === null) {
      return null;
    }

    try {
      const parsed = checkInPromptSchema.safeParse(JSON.parse(value));

      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  remember(prompt: NewCheckInPrompt) {
    const value = JSON.stringify(prompt);

    persist(() =>
      this.#db
        .insert(trackingMetadata)
        .values({ key: CHECK_IN_PROMPT_KEY, value })
        .onConflictDoUpdate({ target: trackingMetadata.key, set: { value } })
        .run()
    );
  }

  forget() {
    persist(() =>
      this.#db
        .delete(trackingMetadata)
        .where(eq(trackingMetadata.key, CHECK_IN_PROMPT_KEY))
        .run()
    );
  }
}
