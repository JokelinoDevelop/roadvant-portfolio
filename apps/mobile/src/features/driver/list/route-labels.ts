import type { DriverRequestListResponseDtoOutput } from "@roadvant/api-client";

export type DriverListItem = DriverRequestListResponseDtoOutput["data"][number];

type RouteStop = DriverListItem["pickup"];

/** City (or location name) with its region, e.g. "Atlanta, GA". */
export function placeLabel(stop: RouteStop, fallback: string) {
  const name = stop?.city?.trim() || stop?.locationName?.trim();

  if (!name) {
    return fallback;
  }

  const region = stop?.region?.trim();

  return region ? `${name}, ${regionCode(region)}` : name;
}

const US_STATE_CODES = new Map([
  ["alabama", "AL"],
  ["alaska", "AK"],
  ["arizona", "AZ"],
  ["arkansas", "AR"],
  ["california", "CA"],
  ["colorado", "CO"],
  ["connecticut", "CT"],
  ["delaware", "DE"],
  ["district of columbia", "DC"],
  ["florida", "FL"],
  ["georgia", "GA"],
  ["hawaii", "HI"],
  ["idaho", "ID"],
  ["illinois", "IL"],
  ["indiana", "IN"],
  ["iowa", "IA"],
  ["kansas", "KS"],
  ["kentucky", "KY"],
  ["louisiana", "LA"],
  ["maine", "ME"],
  ["maryland", "MD"],
  ["massachusetts", "MA"],
  ["michigan", "MI"],
  ["minnesota", "MN"],
  ["mississippi", "MS"],
  ["missouri", "MO"],
  ["montana", "MT"],
  ["nebraska", "NE"],
  ["nevada", "NV"],
  ["new hampshire", "NH"],
  ["new jersey", "NJ"],
  ["new mexico", "NM"],
  ["new york", "NY"],
  ["north carolina", "NC"],
  ["north dakota", "ND"],
  ["ohio", "OH"],
  ["oklahoma", "OK"],
  ["oregon", "OR"],
  ["pennsylvania", "PA"],
  ["rhode island", "RI"],
  ["south carolina", "SC"],
  ["south dakota", "SD"],
  ["tennessee", "TN"],
  ["texas", "TX"],
  ["utah", "UT"],
  ["vermont", "VT"],
  ["virginia", "VA"],
  ["washington", "WA"],
  ["west virginia", "WV"],
  ["wisconsin", "WI"],
  ["wyoming", "WY"],
]);

/** "Georgia" -> "GA"; regions outside the US table are kept as written. */
function regionCode(region: string) {
  return US_STATE_CODES.get(region.toLowerCase()) ?? region;
}

/** Short "Atlanta → Joliet" route for compact rows. */
export function routeLabel(item: DriverListItem) {
  const origin =
    item.pickup?.city?.trim() || item.pickup?.locationName?.trim() || "Pickup";

  const destination =
    item.dropoff?.city?.trim() ||
    item.dropoff?.locationName?.trim() ||
    "Destination";

  return `${origin} → ${destination}`;
}

/** Up to two initials for an avatar tile, e.g. "Cedar Ridge Freight" → "CR". */
export function nameInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  return initials || "?";
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const METERS_PER_MILE = 1609.344;

/** Routed driving distance in whole miles, e.g. "716 mi". */
export function formatMiles(meters: number) {
  return `${Math.round(meters / METERS_PER_MILE).toLocaleString("en-US")} mi`;
}

/** The offered rate in whole dollars, e.g. "$2,450". */
export function formatRate(rateCents: number) {
  return usd.format(Math.round(rateCents / 100));
}

/** Pay per driven mile, e.g. "$2.45/mi". */
export function formatRatePerMile(ratePerMileCents: number) {
  return `$${(ratePerMileCents / 100).toFixed(2)}/mi`;
}

const EQUIPMENT_NAMES = {
  dry_van: "Dry van",
  reefer: "Reefer",
  flatbed: "Flatbed",
  step_deck: "Step deck",
  power_only: "Power only",
  other: "Other equipment",
} as const;

type EquipmentFields = {
  equipmentType: keyof typeof EQUIPMENT_NAMES | null;
  trailerLengthFt: number | null;
};

/** "Dry van 53′"; null when the broker gave no equipment. */
export function equipmentLabel({
  equipmentType,
  trailerLengthFt,
}: EquipmentFields) {
  if (!equipmentType) {
    return null;
  }

  const name = EQUIPMENT_NAMES[equipmentType];

  return trailerLengthFt ? `${name} ${trailerLengthFt}′` : name;
}
