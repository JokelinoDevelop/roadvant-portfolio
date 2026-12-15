import type { AddressSearchResponseDtoOutput } from "@roadvant/api-client";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Search } from "lucide-react";
import { useState } from "react";
import { useDebounce } from "use-debounce";

import { Picker } from "@/components/app/picker";
import type { PickerOption } from "@/components/app/picker";
import { customersQueries } from "@/features/customers/customers.queries";
import type { CustomerLocation } from "@/features/customers/customers.types";

import type { PlannedStop } from "./create-delivery-form.options";
import { deliveryPlanningQueries } from "./delivery-planning.queries";

export type AddressResult = AddressSearchResponseDtoOutput["results"][number];

/** What the place search picked: one of the customer's saved places, or a looked-up address. */
export type PickedPlace =
  | { source: "saved"; location: CustomerLocation }
  | { source: "address"; address: AddressResult };

type StopPlacePickerProps = {
  organizationId: string;
  customerId: string;
  customerName: string | null;
  stop: PlannedStop;
  /** The picker's own id, unique among the form's stops. */
  id: string;
  labelledBy: string;
  describedBy?: string;
  invalid: boolean;
  onPick: (place: PickedPlace) => void;
  /** Opens the typed address fields, for a place the search cannot find. */
  onTypeAddress: () => void;
  /** Starts a new saved place for the customer, named as typed. */
  onAddPlace: (name: string) => void;
};

type PlaceOption = PickerOption & { place: PickedPlace | null };

const savedLead = { icon: <MapPin /> };
const addressLead = { icon: <Search /> };

/** "910 South Milliken Avenue, Ontario, CA" */
export function placeLine(place: {
  street: string | null;
  city: string | null;
  region: string | null;
}) {
  return [place.street, place.city, place.region].filter(Boolean).join(", ");
}

function matches(location: CustomerLocation, query: string) {
  const haystack = [
    location.name,
    location.street,
    location.city,
    location.region,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return query.split(/\s+/u).every((word) => haystack.includes(word));
}

/** "Used 14 times"; nothing before the first load. */
function usedText(useCount: number) {
  if (useCount === 0) {
    return;
  }

  return { label: useCount === 1 ? "Used once" : `Used ${useCount} times` };
}

/** Why the list is empty, when that needs saying. */
function emptyTextOf(
  query: string,
  status: AddressSearchResponseDtoOutput["status"] | undefined
) {
  if (status === "disabled" && query.length >= 3) {
    return "Address search is off for this workspace. Pick a saved place or type the address.";
  }

  if (status === "unavailable") {
    return "Address search is busy. Keep typing, or type the address.";
  }

  if (query.length === 0) {
    return "No saved places for this customer yet. Type a street or city to search.";
  }

  return query.length < 3
    ? "Keep typing to search addresses."
    : "No match. Try a city or street.";
}

/** The stop's place as the picker shows it once chosen. */
function chosenPlace(stop: PlannedStop): PlaceOption | null {
  const name = stop.locationName.trim() || stop.city.trim();

  if (!name) {
    return null;
  }

  return {
    id: "chosen",
    name,
    detail:
      placeLine({
        street: stop.street || null,
        city: stop.city || null,
        region: stop.region || null,
      }) || undefined,
    lead: savedLead,
    place: null,
  };
}

/**
 * One search for a stop's place: the customer's saved places first, then
 * addresses from the geocoder, and typing the address by hand as the way out.
 */
export function StopPlacePicker({
  organizationId,
  customerId,
  customerName,
  stop,
  id,
  labelledBy,
  describedBy,
  invalid,
  onPick,
  onTypeAddress,
  onAddPlace,
}: StopPlacePickerProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery] = useDebounce(query.trim(), 400);
  const normalized = query.trim().toLowerCase();

  const { data: locations = [] } = useQuery(
    customersQueries.locations(organizationId, customerId)
  );

  const addressSearch = useQuery(
    deliveryPlanningQueries.addressSearch(organizationId, debouncedQuery)
  );

  // The places this customer uses most come first.
  const saved: PlaceOption[] = locations
    .filter((location) => !normalized || matches(location, normalized))
    .toSorted((first, second) => second.useCount - first.useCount)
    .map((location) => ({
      id: `saved:${location.id}`,
      name: location.name,
      detail: placeLine(location) || undefined,
      lead: savedLead,
      status: usedText(location.useCount),
      place: { source: "saved", location },
    }));

  const typed = query.trim();

  const addresses: PlaceOption[] = (addressSearch.data?.results ?? []).map(
    (address) => ({
      id: `address:${address.latitude},${address.longitude},${address.name}`,
      name: address.name,
      detail:
        placeLine({
          street:
            address.street && address.street !== address.name
              ? address.street
              : null,
          city: address.city,
          region: address.region,
        }) || undefined,
      lead: addressLead,
      place: { source: "address", address },
    })
  );

  const searching =
    normalized.length >= 3 &&
    (debouncedQuery !== query.trim() || addressSearch.isFetching);

  return (
    <Picker<PlaceOption>
      aria-describedby={describedBy}
      aria-labelledby={labelledBy}
      emptyText={emptyTextOf(normalized, addressSearch.data?.status)}
      footer={
        typed && customerId
          ? {
              label: `Add “${typed}” as a new place`,
              detail: "Saves it for this customer",
              onSelect: () => onAddPlace(typed),
            }
          : {
              label: "Type the address instead",
              detail: "For a place the search cannot find",
              onSelect: onTypeAddress,
            }
      }
      id={id}
      invalid={invalid}
      loading={searching && saved.length === 0}
      onSearchChange={setQuery}
      onValueChange={(option) => {
        if (option.place) {
          onPick(option.place);
        }
      }}
      placeholder="Search places or addresses…"
      sections={[
        {
          label: customerName
            ? `Saved places for ${customerName}`
            : "Saved places",
          options: saved,
        },
        { label: "Addresses", options: addresses },
      ]}
      size="compact"
      value={chosenPlace(stop)}
    />
  );
}
