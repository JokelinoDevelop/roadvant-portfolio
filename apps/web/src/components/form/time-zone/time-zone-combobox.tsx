import { useState } from "react";

import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
} from "@/components/ui/combobox";
import {
  describeTimeZone,
  formatTimeInZone,
  formatTimeZoneLabel,
  timeZoneMatches,
} from "@/lib/time-zone-name";

import type { TimeZoneGroup } from "./group-time-zones";
import { useTimeZoneGroups } from "./use-time-zone-options";

type TimeZoneComboboxProps = {
  id: string;
  value: string;
  onChange: (timeZone: string) => void;
  /** The saved zone, kept in the list even if the runtime no longer lists it. */
  savedTimeZone: string;
  name?: string;
  disabled?: boolean;
  invalid?: boolean;
  onBlur?: () => void;
};

/**
 * A searchable zone picker that speaks in names people use: "Central Time
 * (Chicago)", found by typing "central", "CST" or a city. The value is the
 * IANA identifier.
 */
export function TimeZoneCombobox({
  id,
  value,
  onChange,
  savedTimeZone,
  name,
  disabled = false,
  invalid = false,
  onBlur,
}: TimeZoneComboboxProps) {
  const groups = useTimeZoneGroups(savedTimeZone);
  // Read when the list opens, so each row can show its clock.
  const [openedAt, setOpenedAt] = useState<Date | null>(null);

  return (
    <Combobox
      disabled={disabled}
      filter={(timeZone: string, query) => timeZoneMatches(timeZone, query)}
      items={groups}
      itemToStringLabel={formatTimeZoneLabel}
      name={name}
      onOpenChange={(open) => {
        if (open) {
          setOpenedAt(new Date());
        }
      }}
      onValueChange={(next: string | null) => {
        if (next !== null) {
          onChange(next);
        }
      }}
      value={value}
    >
      <ComboboxInput
        aria-invalid={invalid}
        disabled={disabled}
        id={id}
        onBlur={onBlur}
        // The field holds the chosen zone's name: select it, so typing a
        // search replaces it instead of being added to it.
        onFocus={(event) => event.currentTarget.select()}
        placeholder="Search a city or time zone"
      />
      <ComboboxContent>
        <ComboboxEmpty>
          No time zone matches. Try a large city nearby.
        </ComboboxEmpty>
        <ComboboxList>
          {(group: TimeZoneGroup) => (
            <ComboboxGroup
              key={group.value}
              className="group/time-zone"
              items={group.items}
            >
              <ComboboxLabel>{group.value}</ComboboxLabel>
              <ComboboxCollection>
                {(timeZone: string) => {
                  const { name: zoneName, place } = describeTimeZone(timeZone);

                  return (
                    <ComboboxItem key={timeZone} value={timeZone}>
                      <span className="min-w-0 flex-1 truncate">
                        {zoneName}
                        {place ? (
                          <span className="text-muted-foreground">
                            {" "}
                            · {place}
                          </span>
                        ) : null}
                      </span>
                      {openedAt ? (
                        <span className="text-muted-foreground text-meta shrink-0 tabular-nums">
                          {formatTimeInZone(timeZone, openedAt)}
                        </span>
                      ) : null}
                    </ComboboxItem>
                  );
                }}
              </ComboboxCollection>
              <ComboboxSeparator className="group-last/time-zone:hidden" />
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
