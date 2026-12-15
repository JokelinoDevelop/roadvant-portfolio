import { describe, expect, it, vi } from "vitest";

import { EMPTY_PROXIMITY } from "./tracking-proximity";
import type { ProximityState, SamplingProfile } from "./tracking-proximity";
import {
  onRegionEvent,
  syncSamplingProfile,
} from "./tracking-proximity-events";
import type { ProximityEventDeps } from "./tracking-proximity-events";

const NOW = Date.parse("2026-11-17T15:00:00Z");

/** In-memory dependencies: the store's state and calls are observable. */
function fakeDeps(options: {
  recording: boolean;
  accountId?: string | null;
  autoStart?: boolean;
  startFails?: boolean;
}) {
  let state: ProximityState = EMPTY_PROXIMITY;
  let profile: SamplingProfile = "normal";

  const deps = {
    proximity: {
      state: () => state,
      saveState: (next: ProximityState) => {
        state = next;
      },
      activeProfile: () => profile,
      saveActiveProfile: (next: SamplingProfile) => {
        profile = next;
      },
      autoStartNearPickup: () => options.autoStart ?? false,
    },
    isRecording: () => options.recording,
    applyProfile: vi.fn<ProximityEventDeps["applyProfile"]>(),
    sync: vi.fn<ProximityEventDeps["sync"]>(),
    currentAccountId: () =>
      options.accountId === undefined ? "account" : options.accountId,
    startTracking: vi.fn<ProximityEventDeps["startTracking"]>(() =>
      options.startFails
        ? Promise.reject(
            new Error("Background location permission is required.")
          )
        : Promise.resolve()
    ),
    notify: vi.fn<ProximityEventDeps["notify"]>(),
  } satisfies ProximityEventDeps;

  return { deps, profile: () => profile };
}

describe("near a stop", () => {
  it("switches collection to precise sampling and uploads at once on entry, back on exit", async () => {
    const { deps, profile } = fakeDeps({ recording: true });

    await onRegionEvent(deps, { kind: "enter", identifier: "near:a" }, NOW);

    expect(deps.applyProfile).toHaveBeenLastCalledWith("precise");
    expect(profile()).toBe("precise");
    expect(deps.sync).toHaveBeenCalledOnce();

    await onRegionEvent(deps, { kind: "exit", identifier: "near:a" }, NOW);

    expect(deps.applyProfile).toHaveBeenLastCalledWith("normal");
    expect(profile()).toBe("normal");
  });

  it("leaves collection alone when nothing is recording", async () => {
    const { deps } = fakeDeps({ recording: false });

    await onRegionEvent(deps, { kind: "enter", identifier: "near:a" }, NOW);
    await syncSamplingProfile(deps, NOW);

    expect(deps.applyProfile).not.toHaveBeenCalled();
  });
});

describe("near the first pickup", () => {
  it("asks the driver to start sharing", async () => {
    const { deps } = fakeDeps({ recording: false });

    await onRegionEvent(
      deps,
      { kind: "enter", identifier: "pickup:request" },
      NOW
    );

    expect(deps.startTracking).not.toHaveBeenCalled();

    expect(deps.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: "request",
        title: "You're near the pickup",
      })
    );
  });

  it("starts sharing when the driver opted in, and says so", async () => {
    const { deps } = fakeDeps({ recording: false, autoStart: true });

    await onRegionEvent(
      deps,
      { kind: "enter", identifier: "pickup:request" },
      NOW
    );

    expect(deps.startTracking).toHaveBeenCalledWith("request");

    expect(deps.notify).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Sharing your location" })
    );
  });

  it.each([
    { case: "the start fails", startFails: true, accountId: "account" },
    {
      case: "the app has not signed in yet",
      startFails: false,
      accountId: null,
    },
  ])("asks instead when $case", async ({ startFails, accountId }) => {
    const { deps } = fakeDeps({
      recording: false,
      autoStart: true,
      startFails,
      accountId,
    });

    await onRegionEvent(
      deps,
      { kind: "enter", identifier: "pickup:request" },
      NOW
    );

    expect(deps.notify).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: "You're near the pickup" })
    );
  });

  it("does nothing while already sharing", async () => {
    const { deps } = fakeDeps({ recording: true, autoStart: true });

    await onRegionEvent(
      deps,
      { kind: "enter", identifier: "pickup:request" },
      NOW
    );

    expect(deps.startTracking).not.toHaveBeenCalled();
    expect(deps.notify).not.toHaveBeenCalled();
  });
});
