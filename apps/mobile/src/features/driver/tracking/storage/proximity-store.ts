import { eq } from "drizzle-orm";
import { z } from "zod";

import { EMPTY_PROXIMITY } from "../tracking-proximity";
import type { ProximityState, SamplingProfile } from "../tracking-proximity";
import { persist } from "./persist";
import type { TrackingDb } from "./tracking-connection";
import { trackingMetadata } from "./tracking-db-schema";

const PROXIMITY_KEY = "proximity";
const ACTIVE_PROFILE_KEY = "samplingProfile";
const AUTO_START_PREFIX = "autoStartNearPickup:";

const proximityStateSchema = z.object({
  nearStopIds: z.array(z.string()),
  lingerUntil: z.number().int().nullable(),
});

const profileSchema = z.enum(["normal", "precise"]);

/**
 * What region events leave behind for the next one (often in a headless
 * launch): the stops the phone is near, the sampling profile native
 * collection runs with, and each account's automatic-start choice. Kept in
 * the device-wide metadata table; an unreadable value falls back to the
 * default, which is today's behavior.
 */
export class ProximityStore {
  readonly #db: TrackingDb;

  constructor(db: TrackingDb) {
    this.#db = db;
  }

  state(): ProximityState {
    const value = this.#read(PROXIMITY_KEY);

    if (value === null) {
      return EMPTY_PROXIMITY;
    }

    try {
      const parsed = proximityStateSchema.safeParse(JSON.parse(value));

      return parsed.success ? parsed.data : EMPTY_PROXIMITY;
    } catch {
      return EMPTY_PROXIMITY;
    }
  }

  saveState(state: ProximityState) {
    this.#write(PROXIMITY_KEY, JSON.stringify(state));
  }

  /** The profile native collection was last started with. */
  activeProfile(): SamplingProfile {
    const parsed = profileSchema.safeParse(this.#read(ACTIVE_PROFILE_KEY));

    return parsed.success ? parsed.data : "normal";
  }

  saveActiveProfile(profile: SamplingProfile) {
    this.#write(ACTIVE_PROFILE_KEY, profile);
  }

  /** "Start sharing automatically near pickup": off unless the driver turned it on here. */
  autoStartNearPickup(accountId: string) {
    return this.#read(`${AUTO_START_PREFIX}${accountId}`) === "true";
  }

  setAutoStartNearPickup(accountId: string, enabled: boolean) {
    this.#write(`${AUTO_START_PREFIX}${accountId}`, String(enabled));
  }

  #read(key: string) {
    return persist(
      () =>
        this.#db
          .select({ value: trackingMetadata.value })
          .from(trackingMetadata)
          .where(eq(trackingMetadata.key, key))
          .get()?.value ?? null
    );
  }

  #write(key: string, value: string) {
    persist(() =>
      this.#db
        .insert(trackingMetadata)
        .values({ key, value })
        .onConflictDoUpdate({ target: trackingMetadata.key, set: { value } })
        .run()
    );
  }
}
