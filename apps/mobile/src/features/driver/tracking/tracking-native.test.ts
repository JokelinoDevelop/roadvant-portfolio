import * as Location from "expo-location";
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { trackingNative } from "./tracking-native";

const native = vi.hoisted(() => ({
  started: false,
  registered: false,
  permission: "granted",
  start: vi.fn<() => Promise<void>>(),
  stop: vi.fn<() => Promise<void>>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native module boundary.
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native module boundary.
vi.mock("expo-task-manager", () => ({
  isAvailableAsync: () => Promise.resolve(true),
  isTaskDefined: () => true,
  isTaskRegisteredAsync: () => Promise.resolve(native.registered),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native location APIs cannot run in Node.
vi.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: () =>
    Promise.resolve({ status: native.permission }),
  requestBackgroundPermissionsAsync: () =>
    Promise.resolve({ status: native.permission }),
  hasServicesEnabledAsync: () => Promise.resolve(true),
  hasStartedLocationUpdatesAsync: () => Promise.resolve(native.started),
  startLocationUpdatesAsync: native.start,
  stopLocationUpdatesAsync: native.stop,
}));

describe("native collection contract", () => {
  beforeEach(() => {
    native.started = false;
    native.registered = false;
    native.permission = "granted";
    native.start.mockReset();
    native.stop.mockReset();
  });

  it("requires background permission before authorizing a start", async () => {
    native.permission = "denied";

    await expect(trackingNative.requestPermissions()).rejects.toThrow(
      "permission"
    );
  });

  it("does not report success when native start resolves without a registration", async () => {
    await expect(trackingNative.start()).rejects.toThrow("registration");
  });

  it("registers collection with a foreground service and inspects actual native state", async () => {
    native.start.mockImplementation(() => {
      native.started = true;
      native.registered = true;

      return Promise.resolve();
    });

    await trackingNative.start();

    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledWith(
      "roadvant.delivery-location.v1",
      expect.objectContaining({
        timeInterval: 60_000,
        distanceInterval: 0,
        showsBackgroundLocationIndicator: true,
        foregroundService: expect.objectContaining({
          notificationTitle: "Delivery recording active",
        }),
      })
    );

    await expect(trackingNative.inspect()).resolves.toMatchObject({
      registered: true,
      locationStarted: true,
    });
  });

  it("attempts teardown even after a partial native start", async () => {
    native.started = true;
    await trackingNative.stop();

    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledWith(
      "roadvant.delivery-location.v1"
    );
  });
});
