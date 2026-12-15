import type { CustomerLocationResponseDtoOutput } from "@roadvant/api-client";
import { CircleAlert, LoaderCircle, MapPin, MapPinOff } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import type { BadgeVariant } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type GeocodeStatus = CustomerLocationResponseDtoOutput["geocodeStatus"];

const CHIPS: Record<
  GeocodeStatus,
  { label: string; hint: string; variant: BadgeVariant; icon: ReactNode }
> = {
  pending: {
    label: "Locating",
    hint: "Finding this address on the map.",
    variant: "outline-info",
    icon: <LoaderCircle className="animate-spin motion-reduce:animate-none" />,
  },
  resolved: {
    label: "On map",
    hint: "Open this location in OpenStreetMap.",
    variant: "outline-success",
    icon: <MapPin />,
  },
  unresolved: {
    label: "Not found",
    hint: "The map couldn't place this address. Check the street and city.",
    variant: "outline-warning",
    icon: <MapPinOff />,
  },
  failed: {
    label: "Lookup failed",
    hint: "The map lookup kept failing. Edit the address to try again.",
    variant: "outline-destructive",
    icon: <CircleAlert />,
  },
};

type LocationGeocodeChipProps = {
  location: {
    /** What the place is called, for the map link's label. */
    name: string;
    geocodeStatus: GeocodeStatus;
    latitude: number | null;
    longitude: number | null;
  };
};

/**
 * Where an address (a customer location, a driver's home base) stands on the map. A placed location links to its
 * coordinates on OpenStreetMap: a whole map per row would cost a map
 * instance each for a glance.
 */
export function LocationGeocodeChip({ location }: LocationGeocodeChipProps) {
  const chip = CHIPS[location.geocodeStatus];
  const { latitude, longitude } = location;

  const badge =
    location.geocodeStatus === "resolved" &&
    latitude !== null &&
    longitude !== null ? (
      <Badge
        render={
          <a
            aria-label={`${location.name} on OpenStreetMap, ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`}
            href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`}
            rel="noreferrer"
            target="_blank"
          />
        }
        variant={chip.variant}
      >
        {chip.icon}
        {chip.label}
      </Badge>
    ) : (
      <Badge
        aria-label={`Map: ${chip.label}`}
        tabIndex={0}
        variant={chip.variant}
      >
        {chip.icon}
        {chip.label}
      </Badge>
    );

  return (
    <Tooltip>
      <TooltipTrigger render={badge} />
      <TooltipContent>{chip.hint}</TooltipContent>
    </Tooltip>
  );
}
