import type { MapPosition } from "@/components/map/arrival-area-geojson";
import { AddressSearchPicker } from "@/features/deliveries/create-delivery/address-search-picker";

type ZonePlaceSearchProps = {
  organizationId: string;
  disabled: boolean;
  /** The label's id; the search has no visible label of its own. */
  labelledBy: string;
  /** Puts the zone at the address found: the map moves there. */
  onPick: (position: MapPosition) => void;
};

/**
 * Finds the zone's place by address, so nobody has to zoom in from a map of
 * the whole country. Choosing a result places the zone there; the pin can
 * still be dragged afterwards.
 */
export function ZonePlaceSearch({
  organizationId,
  disabled,
  labelledBy,
  onPick,
}: ZonePlaceSearchProps) {
  return (
    <AddressSearchPicker
      disabled={disabled}
      fallback="Find the place on the map."
      labelledBy={labelledBy}
      onPick={(address) => onPick([address.longitude, address.latitude])}
      organizationId={organizationId}
      placeholder="Search an address or city"
    />
  );
}
