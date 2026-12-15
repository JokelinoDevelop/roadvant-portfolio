import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  CalendarClock,
  CircleDashed,
  Container,
  UserRound,
} from "lucide-react";

import type { MenuTriggerAppearance } from "@/components/app/display-menu";
import {
  ActiveFiltersBar,
  FilterChip,
} from "@/components/app/filter-menu/filter-chip";
import type { FilterOptionsField } from "@/components/app/filter-menu/filter-field";
import { FilterMenu } from "@/components/app/filter-menu/filter-menu";
import { carriersQueries } from "@/features/carriers/carriers.queries";
import { customersQueries } from "@/features/customers/customers.queries";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { rosterDriversQueries } from "@/features/roster-drivers/roster-drivers.queries";
import { useNow } from "@/hooks/use-now";

import type { DeliveryTodayCounts } from "../deliveries.types";
import { boardTabOf } from "../dispatch/dispatch-tabs";
import { boardDayLabel, upcomingBoardDays } from "../shared/board-days";
import type { ResolvedDeliveryListSearch } from "../shared/delivery-list-search";
import type { DeliveryListView, TimeView } from "../shared/delivery-list-views";
import type { DeliveryStatus } from "../shared/delivery-status";
import {
  deliveryStatuses,
  deliveryStatusLabels,
} from "../shared/delivery-status";
import {
  CarrierOptions,
  CustomerOptions,
  DriverOptions,
  filterTimeViews,
  NextStopOptions,
  nextStopViewLabels,
  StatusOptions,
} from "./deliveries-filter-options";

export type DeliveriesFiltersProps = {
  organizationId: string;
  search: ResolvedDeliveryListSearch;
  /** Today's counts, shown beside the next-stop choices. */
  today?: DeliveryTodayCounts;
  onStatusChange: (status: DeliveryListView) => void;
  /** Called with no id to drop the filter. */
  onCarrierChange: (carrierId?: string) => void;
  onCustomerChange: (customerId?: string) => void;
  onDriverChange: (rosterDriverId?: string) => void;
  /** A day of the organization's calendar ("2026-12-04"); none drops it. */
  onDayChange: (day?: string) => void;
  /**
   * The schedule has no tabs and no carrier rows to pick out: it is narrowed
   * by driver and customer alone.
   */
  scope?: "board" | "schedule";
};

type DeliveriesFilterMenuProps = DeliveriesFiltersProps & {
  appearance?: MenuTriggerAppearance;
};

/**
 * The Filter button over the delivery list. The board's tabs choose the
 * view; these narrow it by when the next stop is, how a closed load ended,
 * and whose load it is.
 */
export function DeliveriesFilterMenu({
  appearance,
  ...props
}: DeliveriesFilterMenuProps) {
  const { nextStop, status, driver, carrier, customer } =
    useDeliveryFilterFields(props);

  return (
    <FilterMenu
      appearance={appearance}
      fields={
        props.scope === "schedule"
          ? [driver, customer]
          : [nextStop, status, driver, carrier, customer].filter(
              (field) => field !== null
            )
      }
    />
  );
}

type DeliveriesActiveFiltersProps = DeliveriesFiltersProps & {
  /** Drops every chip at once, keeping the tab and the search text. */
  onClearFilters: () => void;
};

/** The applied filters as removable chips, in a row only while any apply. */
export function DeliveriesActiveFilters({
  onClearFilters,
  ...props
}: DeliveriesActiveFiltersProps) {
  const { search } = props;
  const fields = useDeliveryFilterFields(props);
  const board = props.scope !== "schedule";

  const narrowsTab =
    board &&
    (narrowedTimeView(search.status) !== undefined ||
      narrowedStatus(search.status) !== undefined ||
      search.day !== undefined);

  const narrowsOwner =
    search.rosterDriverId !== undefined ||
    (board && search.carrierId !== undefined) ||
    search.customerId !== undefined;

  if (!narrowsTab && !narrowsOwner) {
    return null;
  }

  return (
    <ActiveFiltersBar onClear={onClearFilters}>
      {board ? <TabFilterChips fields={fields} {...props} /> : null}
      <OwnerFilterChips fields={fields} {...props} />
    </ActiveFiltersBar>
  );
}

type FilterChipsProps = DeliveriesFiltersProps & {
  fields: ReturnType<typeof useDeliveryFilterFields>;
};

/** What narrows the open tab: a next-stop slice, a day, or how a load ended. */
function TabFilterChips({
  fields: { nextStop, status },
  search,
  onStatusChange,
  onDayChange,
}: FilterChipsProps) {
  const now = useNow(60_000);
  const timeZone = useOrganizationTimeZone();
  const statusFilter = narrowedStatus(search.status);
  const timeView = narrowedTimeView(search.status);
  const tab = boardTabOf(search.status) ?? "ongoing";

  return (
    <>
      {nextStop && timeView ? (
        <FilterChip
          field={nextStop}
          onRemove={() => onStatusChange(tab)}
          value={nextStopViewLabels[timeView]}
        />
      ) : null}
      {nextStop && search.day ? (
        <FilterChip
          field={nextStop}
          onRemove={() => onDayChange()}
          value={boardDayLabel(search.day, now, timeZone)}
        />
      ) : null}
      {status && statusFilter ? (
        <FilterChip
          field={status}
          onRemove={() => onStatusChange(tab)}
          value={deliveryStatusLabels[statusFilter]}
        />
      ) : null}
    </>
  );
}

/** Whose loads are listed: one driver's, one carrier's, one customer's. */
function OwnerFilterChips({
  fields: { driver, carrier, customer },
  organizationId,
  search,
  scope,
  onDriverChange,
  onCarrierChange,
  onCustomerChange,
}: FilterChipsProps) {
  const carrierName = useQuery(
    carriersQueries.detail(
      organizationId,
      search.carrierId ?? "",
      Boolean(search.carrierId)
    )
  ).data?.name;

  const customerName = useQuery({
    ...customersQueries.detail(organizationId, search.customerId ?? ""),
    enabled: Boolean(search.customerId),
  }).data?.name;

  const driverName = useQuery(
    rosterDriversQueries.detail(
      organizationId,
      search.rosterDriverId ?? "",
      Boolean(search.rosterDriverId)
    )
  ).data?.name;

  return (
    <>
      {search.rosterDriverId ? (
        <FilterChip
          field={driver}
          onRemove={() => onDriverChange()}
          value={driverName ?? "One driver"}
        />
      ) : null}
      {search.carrierId && scope !== "schedule" ? (
        <FilterChip
          field={carrier}
          onRemove={() => onCarrierChange()}
          value={carrierName ?? "One carrier"}
        />
      ) : null}
      {search.customerId ? (
        <FilterChip
          field={customer}
          onRemove={() => onCustomerChange()}
          value={customerName ?? "One customer"}
        />
      ) : null}
    </>
  );
}

/**
 * The filter fields, for the menu and for the chips that reopen them. The
 * coming days are read off the organization's clock, known once the page is
 * in the browser.
 */
function useDeliveryFilterFields({
  organizationId,
  search,
  today,
  onStatusChange,
  onCarrierChange,
  onCustomerChange,
  onDriverChange,
  onDayChange,
}: DeliveriesFiltersProps) {
  const now = useNow(60_000);
  const timeZone = useOrganizationTimeZone();
  const tab = boardTabOf(search.status);
  const statuses = statusChoices(search.status);
  const days = now === null ? [] : upcomingBoardDays(now, timeZone);

  // A closed load has no next stop to filter by.
  const nextStop: FilterOptionsField | null =
    tab === "closeout" || tab === "history"
      ? null
      : {
          icon: <CalendarClock />,
          id: "next-stop",
          label: "Next stop",
          renderOptions: (props) => (
            <NextStopOptions
              {...props}
              day={search.day}
              days={days}
              onChange={onStatusChange}
              onDayChange={onDayChange}
              today={today}
              value={narrowedTimeView(search.status)}
            />
          ),
        };

  const status: FilterOptionsField | null = statuses.length
    ? {
        icon: <CircleDashed />,
        id: "status",
        label: "Status",
        renderOptions: (props) => (
          <StatusOptions
            {...props}
            onChange={onStatusChange}
            statuses={statuses}
            value={narrowedStatus(search.status)}
          />
        ),
      }
    : null;

  const driver: FilterOptionsField = {
    icon: <UserRound />,
    id: "driver",
    label: "Driver",
    renderOptions: (props) => (
      <DriverOptions
        {...props}
        onChange={onDriverChange}
        organizationId={organizationId}
        value={search.rosterDriverId}
      />
    ),
  };

  const carrier: FilterOptionsField = {
    icon: <Container />,
    id: "carrier",
    label: "Carrier",
    renderOptions: (props) => (
      <CarrierOptions
        {...props}
        onChange={onCarrierChange}
        organizationId={organizationId}
        value={search.carrierId}
      />
    ),
  };

  const customer: FilterOptionsField = {
    icon: <Building2 />,
    id: "customer",
    label: "Customer",
    renderOptions: (props) => (
      <CustomerOptions
        {...props}
        onChange={onCustomerChange}
        organizationId={organizationId}
        value={search.customerId}
      />
    ),
  };

  return { carrier, customer, driver, nextStop, status };
}

/** A next-stop slice picked inside a tab, as opposed to the Today and On site tabs. */
function narrowedTimeView(view: DeliveryListView): TimeView | undefined {
  return filterTimeViews.find((timeView) => timeView === view);
}

/**
 * A single status picked inside a tab. The two a load without a driver can
 * be in share a tab of their own, so they are never a filter.
 */
function narrowedStatus(view: DeliveryListView): DeliveryStatus | undefined {
  return deliveryStatuses.find(
    (status) =>
      status === view && status !== "draft" && status !== "awaiting_driver"
  );
}

/**
 * The statuses a tab can be narrowed to: how a closed load ended. Every other
 * tab is one status already, or a slice across them.
 */
function statusChoices(view: DeliveryListView): DeliveryStatus[] {
  return boardTabOf(view) === "history" ? ["completed", "cancelled"] : [];
}
