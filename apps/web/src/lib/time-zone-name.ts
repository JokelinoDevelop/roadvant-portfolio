/**
 * Names for IANA time zones that someone who is not a programmer recognizes:
 * "Central Time (Chicago)" for `America/Chicago`. The identifier is what the
 * app stores and sends; these are only how it is shown and searched.
 */

export type TimeZoneDescription = {
  /** "Central Time": the zone's name the year round. */
  name: string;
  /** "Chicago", or "Knox, Indiana"; empty for a zone that names no place. */
  place: string;
  /** "Central Time (Chicago)". */
  label: string;
  /** Lowercase text a search is matched against: names, city, abbreviations. */
  searchText: string;
};

/** Identifier prefixes that name a region or a convention, not a place. */
const PLACELESS_PREFIXES = new Set(["Etc", "US", "Canada", "Mexico", "Brazil"]);

// A winter and a summer instant, to read both abbreviations (CST and CDT).
const WINTER = new Date("2026-01-15T12:00:00Z");
const SUMMER = new Date("2026-07-15T12:00:00Z");

const descriptions = new Map<string, TimeZoneDescription>();

function namePart(
  timeZone: string,
  timeZoneName: Intl.DateTimeFormatOptions["timeZoneName"],
  at: Date
) {
  return (
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value ?? ""
  );
}

function placeOf(timeZone: string) {
  const [prefix, ...rest] = timeZone.split("/");

  if (rest.length === 0 || PLACELESS_PREFIXES.has(prefix ?? "")) {
    return "";
  }

  // "America/Indiana/Knox" reads as "Knox, Indiana".
  return rest.toReversed().join(", ").replaceAll("_", " ");
}

function describe(timeZone: string): TimeZoneDescription {
  const identifier = timeZone.replaceAll("_", " ");

  try {
    const generic = namePart(timeZone, "longGeneric", WINTER);
    // Intl calls UTC "GMT"; an offset-only name says less than the identifier.
    const name = timeZone === "UTC" || !generic ? identifier : generic;
    const place = placeOf(timeZone);
    const label = place && !name.includes(place) ? `${name} (${place})` : name;

    const searchText = [
      label,
      identifier,
      identifier.replaceAll("/", " "),
      namePart(timeZone, "shortGeneric", WINTER),
      namePart(timeZone, "short", WINTER),
      namePart(timeZone, "short", SUMMER),
      namePart(timeZone, "long", WINTER),
      namePart(timeZone, "long", SUMMER),
    ]
      .join(" ")
      .toLowerCase();

    return { label, name, place, searchText };
  } catch {
    // Not a zone this runtime knows: show what was saved.
    return {
      label: identifier,
      name: identifier,
      place: "",
      searchText: identifier.toLowerCase(),
    };
  }
}

/** A zone's names, worked out once per zone. */
export function describeTimeZone(timeZone: string): TimeZoneDescription {
  let description = descriptions.get(timeZone);

  if (!description) {
    description = describe(timeZone);
    descriptions.set(timeZone, description);
  }

  return description;
}

/** "Central Time (Chicago)": for a field or a fact naming one exact zone. */
export function formatTimeZoneLabel(timeZone: string) {
  return describeTimeZone(timeZone).label;
}

/** "Central Time": for a sentence, as in "dates in Central Time". */
export function formatTimeZoneName(timeZone: string) {
  return describeTimeZone(timeZone).name;
}

/** Whether every word typed appears in the zone's names. */
export function timeZoneMatches(timeZone: string, query: string) {
  const { searchText } = describeTimeZone(timeZone);

  return query
    .toLowerCase()
    .split(/\s+/u)
    .filter(Boolean)
    .every((word) => searchText.includes(word));
}

/** "12:04 PM": the clock in the zone right now, to confirm a choice. */
export function formatTimeInZone(timeZone: string, at: Date) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(at);
  } catch {
    return "";
  }
}
