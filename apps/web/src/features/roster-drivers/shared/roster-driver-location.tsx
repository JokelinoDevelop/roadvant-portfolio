import type { ReactNode } from "react";

import {
  OrganizationDate,
  OrganizationRelativeTime,
} from "@/components/app/organization-time";

import type {
  PlacedRosterDriver,
  RosterDriverOnMap,
} from "../roster-drivers.types";

type Place = { city: string | null; region: string | null };

function placeName(place: Place | null) {
  return place ? [place.city, place.region].filter(Boolean).join(", ") : "";
}

/** Whether the driver has a place a map can draw. */
export function isPlacedRosterDriver(
  driver: RosterDriverOnMap
): driver is PlacedRosterDriver {
  return driver.position !== null;
}

/** A driver's place in words; `place` is null when nothing is known. */
type RosterDriverLocation = { place: string | null; source: ReactNode };

/**
 * Where a driver is in words, and how that is known: on a load, the town it
 * ends in and when the truck last reported; otherwise their last drop or
 * their home base.
 */
export function rosterDriverLocation(
  driver: RosterDriverOnMap
): RosterDriverLocation {
  const { position } = driver;

  if (driver.availability.status === "on_load") {
    const destination = placeName(driver.headingTo);

    return {
      place: destination ? `Heading to ${destination}` : "On the road",
      source: position?.at ? (
        <>
          Truck seen <OrganizationRelativeTime value={position.at} />
        </>
      ) : (
        "Truck not reporting"
      ),
    };
  }

  if (!position) {
    return { place: null, source: null };
  }

  const place = placeName(position);

  if (position.kind === "home_base") {
    return { place: place || "At their home base", source: "Home base" };
  }

  return {
    place: place || "At their last drop",
    source: position.at ? (
      <>
        Last drop · <OrganizationDate value={position.at} />
      </>
    ) : (
      "Last drop"
    ),
  };
}
