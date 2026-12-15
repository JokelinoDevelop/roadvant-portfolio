import { useNavigate, useSearch } from "@tanstack/react-router";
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

/** The Filter button beside the search: when organizations were created. */
export function OrganizationsFilterMenu() {
  const created = useCreatedFilterField();

  return <FilterMenu fields={[created]} />;
}

/** The applied filter as a chip, in a row only while it applies. */
export function OrganizationsActiveFilters() {
  const { search, setCreatedRange } = useCreatedRange();
  const created = useCreatedFilterField();

  if (!search.createdFrom) {
    return null;
  }

  return (
    <ActiveFiltersBar onClear={() => setCreatedRange(undefined)}>
      <FilterChip
        field={created}
        onRemove={() => setCreatedRange(undefined)}
        value={formatCreatedRange(
          toCreatedRange(search.createdFrom, search.createdTo)
        )}
      />
    </ActiveFiltersBar>
  );
}

function useCreatedFilterField(): FilterField {
  const { search, setCreatedRange } = useCreatedRange();

  return {
    icon: <CalendarDays />,
    id: "created",
    label: "Created",
    renderContent: () => (
      <Calendar
        captionLayout="dropdown"
        min={1}
        mode="range"
        onSelect={setCreatedRange}
        selected={toCreatedRange(search.createdFrom, search.createdTo)}
      />
    ),
  };
}

/** The created range in the URL, as whole days in the viewer's time zone. */
function useCreatedRange() {
  const search = useSearch({ from: "/_protected/organizations/" });
  const navigate = useNavigate({ from: "/organizations/" });

  function setCreatedRange(range: DateRange | undefined) {
    void navigate({
      search: (previous) => ({
        ...previous,
        createdFrom: range?.from
          ? startOfDay(range.from).toISOString()
          : undefined,
        createdTo: range?.to ? endOfDay(range.to).toISOString() : undefined,
        page: 1,
      }),
    });
  }

  return { search, setCreatedRange };
}
