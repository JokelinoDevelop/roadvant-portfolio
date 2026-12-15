import type { ProximityStore } from "./storage/proximity-store";
import {
  applyRegionEvent,
  parseRegionIdentifier,
  pickupArrivalAction,
  samplingProfileFor,
} from "./tracking-proximity";
import type { RegionEvent } from "./tracking-proximity";

type LocalNotice = { title: string; body: string; requestId: string };

/** What a region event may touch; injected so the decisions are testable. */
export type ProximityEventDeps = {
  proximity: Pick<
    ProximityStore,
    | "state"
    | "saveState"
    | "activeProfile"
    | "saveActiveProfile"
    | "autoStartNearPickup"
  >;
  /** Whether this phone is recording a delivery now. */
  isRecording: () => boolean;
  applyProfile: (profile: "normal" | "precise") => Promise<void>;
  sync: () => Promise<void>;
  /** The signed-in account; null in a headless launch before the app opens. */
  currentAccountId: () => string | null;
  startTracking: (requestId: string) => Promise<void>;
  notify: (notice: LocalNotice) => Promise<void>;
};

/**
 * Brings native collection to the profile the proximity state calls for. Runs
 * after each region event and each saved batch, so precise sampling also ends
 * when its linger after a departure runs out.
 */
export async function syncSamplingProfile(
  deps: ProximityEventDeps,
  now: number
) {
  const wanted = deps.isRecording()
    ? samplingProfileFor(deps.proximity.state(), now)
    : "normal";

  if (wanted === deps.proximity.activeProfile()) {
    return;
  }

  await deps.applyProfile(wanted);
  deps.proximity.saveActiveProfile(wanted);
}

const PROMPT: Omit<LocalNotice, "requestId"> = {
  title: "You're near the pickup",
  body: "Start sharing your location for this delivery?",
};

const STARTED: Omit<LocalNotice, "requestId"> = {
  title: "Sharing your location",
  body: "Started automatically near the pickup. Stop it in Roadvant.",
};

/**
 * Near the first pickup: ask, or start when the driver opted in. A start
 * needs the signed-in account, which a headless launch does not have yet;
 * then, and on any failed start, the driver is asked instead.
 */
async function onNearPickup(deps: ProximityEventDeps, requestId: string) {
  const accountId = deps.currentAccountId();

  const action = pickupArrivalAction({
    recording: deps.isRecording(),
    autoStart:
      accountId !== null && deps.proximity.autoStartNearPickup(accountId),
  });

  if (action === "none") {
    return;
  }

  if (action === "start") {
    try {
      await deps.startTracking(requestId);
      await deps.notify({ ...STARTED, requestId });

      return;
    } catch {
      // Permission, network or server refusal: fall back to asking.
    }
  }

  await deps.notify({ ...PROMPT, requestId });
}

/** Handles one OS region event. */
export async function onRegionEvent(
  deps: ProximityEventDeps,
  event: RegionEvent,
  now: number
) {
  const target = parseRegionIdentifier(event.identifier);

  if (target?.kind === "pickup") {
    if (event.kind === "enter") {
      await onNearPickup(deps, target.requestId);
    }

    return;
  }

  if (target?.kind !== "near_stop") {
    return;
  }

  deps.proximity.saveState(applyRegionEvent(deps.proximity.state(), event));
  await syncSamplingProfile(deps, now);

  // Points already waiting reach the server at once, before the arrival.
  if (event.kind === "enter") {
    await deps.sync();
  }
}
