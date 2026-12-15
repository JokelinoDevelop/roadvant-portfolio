// @vitest-environment node
import { describe, expect, it } from "vitest";

import { ProximityStore } from "./proximity-store";
import { openTestDatabase } from "./tracking-sqlite.test-utils";

describe(ProximityStore, () => {
  it("keeps each account's automatic-start choice, off by default", () => {
    const store = new ProximityStore(openTestDatabase().db);

    expect(store.autoStartNearPickup("a")).toBeFalsy();

    store.setAutoStartNearPickup("a", true);

    expect(store.autoStartNearPickup("a")).toBeTruthy();
    expect(store.autoStartNearPickup("b")).toBeFalsy();

    store.setAutoStartNearPickup("a", false);

    expect(store.autoStartNearPickup("a")).toBeFalsy();
  });

  it("round-trips the proximity state and falls back to the default when unreadable", () => {
    const store = new ProximityStore(openTestDatabase().db);
    const state = { nearStopIds: ["stop"], lingerUntil: 123 };

    store.saveState(state);

    expect(store.state()).toStrictEqual(state);
    expect(store.activeProfile()).toBe("normal");

    store.saveActiveProfile("precise");

    expect(store.activeProfile()).toBe("precise");
  });
});
