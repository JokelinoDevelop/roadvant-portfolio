import { endOfDay, startOfDay } from "date-fns";
import { CalendarDays } from "lucide-react";
import type { DateRange } from "react-day-picker";

import {
  ActiveFiltersBar,
  FilterChip,
} from "@/components/app/filter-menu/filter-chip";
import type { FilterField } from "@/components/app/filter-menu/filter-field";
import { FilterMenu } from "@/components/app/filter-menu/filter-menu";
import { Calendar } from "@/components/ui/calendar";
import { formatCreatedRange, toCreatedRange } from "@/lib/date-formatting";

import { useUsersControls } from "./use-users-controls";

/** The Filter button beside the directory's search: when people joined. */
export function UsersFilterMenu() {
  const created = useJoinedFilterField();

  return <FilterMenu fields={[created]} />;
}

/** The applied filters as chips, in a row only while any apply. */
export function UsersActiveFilters() {
  const { search, navigate, activeCount, clearFilters } = useUsersControls();
  const created = useJoinedFilterField();

  if (!activeCount || !search.createdFrom) {
    return null;
  }

  return (
    <ActiveFiltersBar onClear={clearFilters}>
      <FilterChip
        field={created}
        onRemove={() => {
          void navigate({
            search: (prev) => ({
              ...prev,
              createdFrom: undefined,
              createdTo: undefined,
              page: 1,
            }),
          });
        }}
        value={formatCreatedRange(
          toCreatedRange(search.createdFrom, search.createdTo)
        )}
      />
    </ActiveFiltersBar>
  );
}

function useJoinedFilterField(): FilterField {
  const { search, navigate } = useUsersControls();

  return {
    icon: <CalendarDays />,
    id: "created",
    label: "Joined",
    renderContent: () => (
      <Calendar
        captionLayout="dropdown"
        min={1}
        mode="range"
        onSelect={(range: DateRange | undefined) => {
          void navigate({
            search: (prev) => ({
              ...prev,
              createdFrom: range?.from
                ? startOfDay(range.from).toISOString()
                : undefined,
              createdTo: range?.to
                ? endOfDay(range.to).toISOString()
                : undefined,
              page: 1,
            }),
          });
        }}
        selected={toCreatedRange(search.createdFrom, search.createdTo)}
      />
    ),
  };
}
