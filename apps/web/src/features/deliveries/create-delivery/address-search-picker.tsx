import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { useDebounce } from "use-debounce";

import { Picker } from "@/components/app/picker";
import type { PickerOption } from "@/components/app/picker";

import { deliveryPlanningQueries } from "./delivery-planning.queries";
import { placeLine } from "./stop-place-picker";
import type { AddressResult } from "./stop-place-picker";

type AddressSearchPickerProps = {
  organizationId: string;
  disabled?: boolean;
  /** The label's id; the search has no visible label of its own. */
  labelledBy: string;
  placeholder: string;
  /** What to do instead when the search cannot help: "find it on the map". */
  fallback: string;
  onPick: (address: AddressResult) => void;
};

type AddressOption = PickerOption & { address: AddressResult };

const addressLead = { icon: <Search /> };

/** Why the list is empty, when that needs saying. */
function emptyTextOf(
  query: string,
  status: string | undefined,
  fallback: string
) {
  if (status === "disabled" && query.length >= 3) {
    return `Address search is off for this workspace. ${fallback}`;
  }

  if (status === "unavailable") {
    return `Address search is busy. Keep typing, or ${fallback.charAt(0).toLowerCase()}${fallback.slice(1)}`;
  }

  return query.length < 3
    ? "Type a street, city or business to search."
    : "No match. Try a city or street.";
}

/**
 * Looks an address up by typing, for any form that needs a place: a zone on
 * the map, a driver's home base. The caller decides what a result fills in.
 */
export function AddressSearchPicker({
  organizationId,
  disabled = false,
  labelledBy,
  placeholder,
  fallback,
  onPick,
}: AddressSearchPickerProps) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<AddressOption | null>(null);
  const [debouncedQuery] = useDebounce(query.trim(), 400);

  const addressSearch = useQuery(
    deliveryPlanningQueries.addressSearch(organizationId, debouncedQuery)
  );

  const addresses: AddressOption[] = (addressSearch.data?.results ?? []).map(
    (address) => ({
      id: `${address.latitude},${address.longitude},${address.name}`,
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
      address,
    })
  );

  const typed = query.trim();

  return (
    <Picker<AddressOption>
      aria-labelledby={labelledBy}
      disabled={disabled}
      emptyText={emptyTextOf(typed, addressSearch.data?.status, fallback)}
      loading={
        typed.length >= 3 &&
        (debouncedQuery !== typed || addressSearch.isFetching)
      }
      onSearchChange={setQuery}
      onValueChange={(option) => {
        setPicked(option);
        onPick(option.address);
      }}
      placeholder={placeholder}
      sections={[{ label: "Addresses", options: addresses }]}
      size="compact"
      value={picked}
    />
  );
}
