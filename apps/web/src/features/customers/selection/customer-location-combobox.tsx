import { PenLine } from "lucide-react";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";

import type { CustomerLocation } from "../customers.types";
import { formatLocationAddress } from "../locations/shared/format-location-address";

/** The option that keeps (or switches to) a one-off typed address. */
const TYPED_ADDRESS = "typed-address";

type CustomerLocationComboboxProps = {
  inputId: string;
  /** Current locations, plus an archived one the stop already references. */
  choices: CustomerLocation[];
  disabled: boolean;
  /** Focus the input on mount, when the user asked to change the location. */
  autoFocus: boolean;
  onPick: (location: CustomerLocation | null) => void;
};

/**
 * Searches the customer's locations by name or address, each shown with its
 * address on a second line, plus "Type an address" for a one-off stop.
 */
export function CustomerLocationCombobox({
  inputId,
  choices,
  disabled,
  autoFocus,
  onPick,
}: CustomerLocationComboboxProps) {
  const byId = new Map(choices.map((location) => [location.id, location]));

  function searchText(id: string) {
    const location = byId.get(id);

    return location
      ? `${location.name} ${formatLocationAddress(location)}`.toLowerCase()
      : "";
  }

  return (
    <Combobox
      // Enter picks the best match instead of submitting the stop form.
      autoHighlight
      disabled={disabled}
      filter={(id: string, query) =>
        id === TYPED_ADDRESS ||
        searchText(id).includes(query.trim().toLowerCase())
      }
      items={[...byId.keys(), TYPED_ADDRESS]}
      itemToStringLabel={(id: string) => byId.get(id)?.name ?? ""}
      onValueChange={(id) => {
        if (id !== null) {
          onPick(byId.get(id) ?? null);
        }
      }}
      value={null}
    >
      <ComboboxInput
        autoFocus={autoFocus}
        disabled={disabled}
        id={inputId}
        placeholder="Search saved locations"
      />
      <ComboboxContent>
        <ComboboxEmpty>No matching locations.</ComboboxEmpty>
        <ComboboxList>
          {(id: string) => {
            const location = byId.get(id);

            return location ? (
              <ComboboxItem key={id} value={id} variant="detail">
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{location.name}</span>
                    {location.archivedAt ? (
                      <span className="text-muted-foreground shrink-0 text-xs font-normal">
                        Archived
                      </span>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {formatLocationAddress(location)}
                  </span>
                </span>
              </ComboboxItem>
            ) : (
              <ComboboxItem key={id} value={id} variant="detail">
                <PenLine aria-hidden="true" className="text-muted-foreground" />
                Type an address
              </ComboboxItem>
            );
          }}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
