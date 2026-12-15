import type { ZoneKind } from "../zones.types";

export const ZONE_KIND_ITEMS: readonly { label: string; value: ZoneKind }[] = [
  { label: "Yard", value: "yard" },
  { label: "Rest area", value: "rest_area" },
  { label: "Restricted", value: "restricted" },
  { label: "Other", value: "other" },
];

/** What each kind is for, under the kind switch and in the empty state. */
export const zoneKindDescriptions: Record<ZoneKind, string> = {
  yard: "Your own lots and drop yards.",
  rest_area: "Where drivers stop to rest or wait.",
  restricted: "A truck inside shows under Needs attention.",
  other: "Any other place you want to watch.",
};

/** The badge each kind wears in lists; restricted reads as a warning. */
export const zoneKindBadge = {
  yard: "success",
  rest_area: "secondary",
  restricted: "destructive",
  other: "outline-muted",
} as const satisfies Record<ZoneKind, string>;

/** The kind's dot in the map legend, in the map's own colours. */
export const zoneKindLegendTone = {
  yard: "zone-yard",
  rest_area: "zone-rest-area",
  restricted: "zone-restricted",
  other: "zone-other",
} as const satisfies Record<ZoneKind, string>;

export function zoneKindLabel(kind: ZoneKind) {
  return ZONE_KIND_ITEMS.find((item) => item.value === kind)?.label ?? kind;
}
