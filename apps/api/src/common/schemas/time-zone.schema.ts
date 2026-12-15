import { z } from "zod";

/** Default organization time zone until an owner or manager changes it. */
export const DEFAULT_ORGANIZATION_TIME_ZONE = "America/Chicago";

// V8 lists only region zones; UTC is valid IANA and offered by the web picker.
const supportedTimeZones = new Set([
  "UTC",
  ...Intl.supportedValuesOf("timeZone"),
]);

// `Area/Location` names only. Intl also accepts UTC offsets such as
// `+01:00`, which PostgreSQL reads with the opposite sign.
const zoneNamePattern = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/u;

/**
 * The runtime lists one name per zone, often the older alias
 * (`Asia/Calcutta`), while browsers may report the current one
 * (`Asia/Kolkata`). Both are IANA names, so any named zone Intl can resolve
 * is accepted.
 */
function isIanaTimeZone(value: string): boolean {
  if (supportedTimeZones.has(value)) {
    return true;
  }

  if (!zoneNamePattern.test(value)) {
    return false;
  }

  try {
    return Intl.DateTimeFormat("en", { timeZone: value }) !== undefined;
  } catch {
    // Intl throws a RangeError for a name it does not know.
    return false;
  }
}

/** An IANA time zone the runtime's Intl implementation recognizes. */
export const ianaTimeZoneSchema = z.string().refine(isIanaTimeZone, {
  error: "Choose a valid IANA time zone.",
});
