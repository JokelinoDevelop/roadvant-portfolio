import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";

import { matchesFilterQuery } from "@/components/app/filter-menu/filter-field";
import type { FilterOptionsProps } from "@/components/app/filter-menu/filter-field";
import {
  FilterOption,
  FilterOptionsMessage,
} from "@/components/app/filter-menu/filter-options";
import { carriersQueries } from "@/features/carriers/carriers.queries";
import { customersQueries } from "@/features/customers/customers.queries";
import { rosterDriversQueries } from "@/features/roster-drivers/roster-drivers.queries";

import type { DeliveryTodayCounts } from "../deliveries.types";
import type { BoardDay } from "../shared/board-days";
import type { TimeView } from "../shared/delivery-list-views";
import type { DeliveryStatus } from "../shared/delivery-status";
import { deliveryStatusLabels } from "../shared/delivery-status";
import { DeliveryStatusGlyph } from "../shared/delivery-status-glyph";

const SEARCH_DEBOUNCE_MS = 250;
const OPTION_LIMIT = 20;

type StatusOptionsProps = FilterOptionsProps & {
  statuses: DeliveryStatus[];
  value: DeliveryStatus | undefined;
  onChange: (status: DeliveryStatus) => void;
};

export function StatusOptions({
  query,
  onDone,
  statuses,
  value,
  onChange,
}: StatusOptionsProps) {
  const matching = statuses.filter((status) =>
    matchesFilterQuery(deliveryStatusLabels[status], query)
  );

  if (matching.length === 0) {
    return <FilterOptionsMessage>No statuses match.</FilterOptionsMessage>;
  }

  return matching.map((status) => (
    <FilterOption
      checked={status === value}
      icon={<DeliveryStatusGlyph status={status} />}
      key={status}
      label={deliveryStatusLabels[status]}
      onSelect={() => {
        onChange(status);
        onDone();
      }}
      value={status}
    />
  ));
}

/**
 * The next-stop views the filter offers. Today and On site are tabs of the
 * board, so they are not offered a second time here.
 */
export const filterTimeViews = [
  "today_pickups",
  "today_drops",
  "arriving",
] as const satisfies readonly TimeView[];

/** The next-stop views, as the filter and its chip name them. */
export const nextStopViewLabels: Record<TimeView, string> = {
  today: "Today",
  today_pickups: "Pickup today",
  today_drops: "Drop-off today",
  on_site: "On site",
  arriving: "Arriving next 4 h",
};

function nextStopCount(
  view: TimeView,
  today: DeliveryTodayCounts | undefined
): number | undefined {
  if (!today) {
    return undefined;
  }

  const counts: Partial<Record<TimeView, number>> = {
    on_site: today.onSite,
    today: today.pickups + today.drops,
    today_drops: today.drops,
    today_pickups: today.pickups,
  };

  return counts[view];
}

type NextStopOptionsProps = FilterOptionsProps & {
  value: TimeView | undefined;
  today: DeliveryTodayCounts | undefined;
  onChange: (view: TimeView) => void;
  /** The chosen day ("2026-12-04"), when the list is narrowed to one. */
  day: string | undefined;
  /** The coming days on the organization's calendar, tomorrow first. */
  days: BoardDay[];
  onDayChange: (day: string) => void;
};

/**
 * Deliveries by when their next stop is: today's pickups or drop-offs with
 * their counts, the next four hours, or a coming day.
 */
export function NextStopOptions({
  query,
  onDone,
  value,
  today,
  onChange,
  day,
  days,
  onDayChange,
}: NextStopOptionsProps) {
  const matchingViews = filterTimeViews.filter((view) =>
    matchesFilterQuery(nextStopViewLabels[view], query)
  );

  const matchingDays = days.filter(({ label }) =>
    matchesFilterQuery(label, query)
  );

  if (matchingViews.length === 0 && matchingDays.length === 0) {
    return <FilterOptionsMessage>No options match.</FilterOptionsMessage>;
  }

  return (
    <>
      {matchingViews.map((view) => (
        <FilterOption
          checked={view === value}
          count={nextStopCount(view, today)}
          key={view}
          label={nextStopViewLabels[view]}
          onSelect={() => {
            onChange(view);
            onDone();
          }}
          value={view}
        />
      ))}
      {matchingDays.map((option) => (
        <FilterOption
          checked={option.value === day}
          key={option.value}
          label={option.label}
          onSelect={() => {
            onDayChange(option.value);
            onDone();
          }}
          value={option.value}
        />
      ))}
    </>
  );
}

type RecordOptionsProps = FilterOptionsProps & {
  organizationId: string;
  value: string | undefined;
  onChange: (id: string) => void;
};

/**
 * Carriers matching the query, searched on the server. Blocked carriers stay
 * offered: their existing loads still need finding.
 */
export function CarrierOptions({
  query,
  onDone,
  organizationId,
  value,
  onChange,
}: RecordOptionsProps) {
  const [search] = useDebounce(query.trim(), SEARCH_DEBOUNCE_MS);

  const { data, isPending, isError } = useQuery(
    carriersQueries.list(organizationId, {
      archived: false,
      page: 1,
      pageSize: OPTION_LIMIT,
      search,
      sort: "asc",
      sortBy: "name",
      status: "all",
    })
  );

  return (
    <RecordOptions
      error={isError}
      loading={isPending}
      noun="carriers"
      onSelect={(id) => {
        onChange(id);
        onDone();
      }}
      records={data?.data}
      value={value}
    />
  );
}

/** Active customers matching the query, searched on the server. */
export function CustomerOptions({
  query,
  onDone,
  organizationId,
  value,
  onChange,
}: RecordOptionsProps) {
  const [search] = useDebounce(query.trim(), SEARCH_DEBOUNCE_MS);

  const { data, isPending, isError } = useQuery(
    customersQueries.list(organizationId, {
      page: 1,
      pageSize: OPTION_LIMIT,
      search,
      status: "active",
    })
  );

  return (
    <RecordOptions
      error={isError}
      loading={isPending}
      noun="customers"
      onSelect={(id) => {
        onChange(id);
        onDone();
      }}
      records={data?.data}
      value={value}
    />
  );
}

/**
 * The organization's own drivers matching the query, searched on the server.
 * Archived drivers take no loads and are left out.
 */
export function DriverOptions({
  query,
  onDone,
  organizationId,
  value,
  onChange,
}: RecordOptionsProps) {
  const [search] = useDebounce(query.trim(), SEARCH_DEBOUNCE_MS);

  const { data, isPending, isError } = useQuery(
    rosterDriversQueries.list(organizationId, {
      archived: false,
      availability: "all",
      layout: "list",
      page: 1,
      pageSize: OPTION_LIMIT,
      search,
      sort: "asc",
      sortBy: "name",
    })
  );

  return (
    <RecordOptions
      error={isError}
      loading={isPending}
      noun="drivers"
      onSelect={(id) => {
        onChange(id);
        onDone();
      }}
      records={data?.data}
      value={value}
    />
  );
}

type RecordOptionsListProps = {
  records: { id: string; name: string }[] | undefined;
  loading: boolean;
  error: boolean;
  noun: string;
  value: string | undefined;
  onSelect: (id: string) => void;
};

function RecordOptions({
  records,
  loading,
  error,
  noun,
  value,
  onSelect,
}: RecordOptionsListProps) {
  if (error) {
    return (
      <FilterOptionsMessage>Couldn&apos;t load {noun}.</FilterOptionsMessage>
    );
  }

  if (loading) {
    return <FilterOptionsMessage>Loading {noun}…</FilterOptionsMessage>;
  }

  if (!records?.length) {
    return <FilterOptionsMessage>No {noun} found.</FilterOptionsMessage>;
  }

  return records.map((record) => (
    <FilterOption
      checked={record.id === value}
      key={record.id}
      label={record.name}
      onSelect={() => onSelect(record.id)}
      value={record.id}
    />
  ));
}
