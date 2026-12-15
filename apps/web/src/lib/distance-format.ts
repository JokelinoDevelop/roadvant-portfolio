const METERS_PER_MILE = 1609.344;
const FEET_PER_METER = 3.28084;

/** Whole miles, "412 mi": routed and straight-line distances alike are approximate, so a rounded figure is honest. */
export function formatMiles(meters: number) {
  return `${Math.round(meters / METERS_PER_MILE).toLocaleString("en-US")} mi`;
}

/** "490 ft": a short distance to the nearest ten feet, as people say it. */
export function formatFeet(meters: number) {
  const feet = Math.round((meters * FEET_PER_METER) / 10) * 10;

  return `${feet.toLocaleString("en-US")} ft`;
}
