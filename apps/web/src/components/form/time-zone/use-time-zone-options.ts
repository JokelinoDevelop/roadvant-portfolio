import { useMemo, useSyncExternalStore } from "react";

import { groupTimeZones } from "./group-time-zones";

/** The zones most of the people using Roadvant work in, east to west. */
const COMMON_TIME_ZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
];

function subscribeToNothing() {
  return () => {
    // The browser's zone does not change while the page is open.
  };
}

function readBrowserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The viewer's own zone; null on the server, which has no viewer. */
function useBrowserTimeZone() {
  return useSyncExternalStore(
    subscribeToNothing,
    readBrowserTimeZone,
    () => null
  );
}

/**
 * Every zone the picker offers, grouped. Zones that share a clock today stay
 * separate, since their daylight-saving rules can differ, and a saved alias
 * such as `US/Eastern` is offered as it was saved, never rewritten.
 */
export function useTimeZoneGroups(savedZone: string) {
  const browserZone = useBrowserTimeZone();

  return useMemo(() => {
    const values = [
      ...new Set(["UTC", savedZone, ...Intl.supportedValuesOf("timeZone")]),
    ]
      .filter(Boolean)
      .toSorted();

    const suggested = [
      ...new Set([savedZone, browserZone ?? "", ...COMMON_TIME_ZONES]),
    ];

    return groupTimeZones(values, suggested);
  }, [browserZone, savedZone]);
}
