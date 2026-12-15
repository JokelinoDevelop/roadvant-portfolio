import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";

import type { BoardLayout } from "@/components/app/layout-switch";
import { listPageClasses } from "@/components/app/list-card";
import { TopBar } from "@/components/app/top-bar";
import { NotOnTeamState } from "@/features/team/teams/not-on-team-state";
import { useCustomerAccess } from "@/features/team/teams/use-customer-access";

import { deliveriesQueries } from "./deliveries.queries";
import { DispatchBoard } from "./dispatch/dispatch-board";
import { DispatchHeader } from "./dispatch/dispatch-header";
import {
  boardTabOf,
  mapBoardView,
  tabTakesDay,
} from "./dispatch/dispatch-tabs";
import type { ScheduleView } from "./schedule/dispatch-schedule";
import type { ResolvedDeliveryListSearch } from "./shared/delivery-list-search";
import type { DeliverySort } from "./shared/delivery-list-sort";
import { defaultListView } from "./shared/delivery-list-views";
import type { DeliveryListView } from "./shared/delivery-list-views";

type DeliveriesPageProps = {
  organizationId: string;
  /** Whether the role may create deliveries, e.g. by duplicating one. */
  canCreateDeliveries: boolean;
};

/**
 * The dispatch board: the loads as a list in a card that fills the window,
 * or a narrow list beside a map of their trucks. Its tabs are the views a
 * dispatcher works from, each with the number of loads it lists. Every tab,
 * filter, selection and layout lives in the URL.
 */
export function DeliveriesPage({
  organizationId,
  canCreateDeliveries,
}: DeliveriesPageProps) {
  const urlSearch = useSearch({ from: "/_protected/deliveries/" });

  // Stable between renders so the table's columns and rows are not rebuilt.
  const search = useMemo<ResolvedDeliveryListSearch>(() => {
    const status = urlSearch.status ?? defaultListView;

    return {
      ...urlSearch,
      // The map has no tab for loads without a truck: it shows Active instead.
      status: urlSearch.layout === "map" ? mapBoardView(status) : status,
    };
  }, [urlSearch]);

  const navigate = useNavigate({ from: "/deliveries/" });
  const { onNoTeam } = useCustomerAccess(organizationId);

  const { data: listPage } = useQuery(
    deliveriesQueries.list(organizationId, search)
  );

  function changeStatus(status: DeliveryListView) {
    void navigate({
      // Each view has its own default ordering; a chosen one stays behind.
      search: (previous) => ({
        ...previous,
        // A chosen day stays only where it still means something: not with
        // another next-stop slice, nor on a tab about today or without stops.
        day:
          status === boardTabOf(status) && tabTakesDay(status)
            ? previous.day
            : undefined,
        page: 1,
        peek: undefined,
        sort: undefined,
        status,
      }),
    });
  }

  function changeDriver(rosterDriverId: string | undefined) {
    void navigate({
      search: (previous) => ({
        ...previous,
        page: 1,
        peek: undefined,
        rosterDriverId,
      }),
    });
  }

  /** Narrows to one day, from a tab a day cannot narrow by way of Active. */
  function changeDay(day: string | undefined) {
    void navigate({
      search: (previous) => ({
        ...previous,
        day,
        page: 1,
        peek: undefined,
        sort: undefined,
        status:
          day === undefined || previous.status === undefined
            ? previous.status
            : dayTab(previous.status),
      }),
    });
  }

  function changeCarrier(carrierId: string | undefined) {
    void navigate({
      search: (previous) => ({
        ...previous,
        carrierId,
        page: 1,
        peek: undefined,
      }),
    });
  }

  function changeCustomer(customerId: string | undefined) {
    void navigate({
      search: (previous) => ({
        ...previous,
        customerId,
        page: 1,
        peek: undefined,
      }),
    });
  }

  function changeSort(sort: DeliverySort | undefined) {
    void navigate({
      search: (previous) => ({ ...previous, page: 1, sort }),
    });
  }

  function changeScheduleView({ from, span }: ScheduleView) {
    void navigate({
      search: (previous) => ({
        ...previous,
        from,
        span: span === "week" ? undefined : span,
      }),
    });
  }

  function changeLayout(layout: BoardLayout) {
    void navigate({
      search: (previous) => ({
        ...previous,
        // The schedule's days belong to the schedule.
        from: undefined,
        span: undefined,
        layout: layout === "list" ? undefined : layout,
        page: 1,
        // A selection belongs to the map.
        peek: undefined,
      }),
    });
  }

  /** The tab alone: no search, no filter that narrows it, any customer and carrier. */
  function clearFilters() {
    void navigate({
      search: (previous) => ({
        ...previous,
        carrierId: undefined,
        customerId: undefined,
        day: undefined,
        page: 1,
        peek: undefined,
        rosterDriverId: undefined,
        search: "",
        status: openTab(previous.status),
      }),
    });
  }

  function clearAppliedFilters() {
    void navigate({
      search: (previous) => ({
        ...previous,
        carrierId: undefined,
        customerId: undefined,
        day: undefined,
        page: 1,
        peek: undefined,
        rosterDriverId: undefined,
        status: openTab(previous.status),
      }),
    });
  }

  function selectDelivery(id?: string) {
    // Pushed, not replaced: back returns to the previous selection.
    void navigate({ search: (previous) => ({ ...previous, peek: id }) });
  }

  // Stable while the URL is: the table rebuilds its columns from this, and
  // rebuilt columns remount every cell (flexRender renders them as components).
  const openDelivery = useCallback(
    (id: string) => {
      void navigate({
        params: { id },
        // The board's state rides along, so the load's page leads back to it.
        search: { ...urlSearch, peek: undefined },
        to: "/deliveries/$id",
      });
    },
    [navigate, urlSearch]
  );

  const hasFilters =
    search.search.length > 0 ||
    search.carrierId !== undefined ||
    search.customerId !== undefined ||
    search.rosterDriverId !== undefined ||
    search.day !== undefined ||
    // The snoozed loads are the other half of Needs attention, not a filter.
    (search.status !== "snoozed" &&
      boardTabOf(search.status) !== search.status);

  // Status counts follow search, customer and carrier only, so with none of
  // those set, all zero means the organization has no loads at all.
  const firstRun =
    !hasFilters &&
    listPage !== undefined &&
    listPage.meta.total === 0 &&
    Object.values(listPage.meta.statusCounts).every((count) => count === 0);

  // No loads to list and no customer to book one for: say why, with no action.
  if (onNoTeam) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <TopBar />
        <NotOnTeamState />
      </div>
    );
  }

  return (
    // On a wide screen the page is exactly the window in both layouts: the
    // loads scroll in their card, so the wheel never has to cross the map.
    <div className={listPageClasses.page}>
      <TopBar />
      <div className={listPageClasses.body}>
        <DispatchHeader
          onCarrierChange={changeCarrier}
          onCustomerChange={changeCustomer}
          onDayChange={changeDay}
          onDriverChange={changeDriver}
          onLayoutChange={changeLayout}
          onStatusChange={changeStatus}
          organizationId={organizationId}
          search={search}
        />
        <DispatchBoard
          canCreateDeliveries={canCreateDeliveries}
          firstRun={firstRun}
          hasFilters={hasFilters}
          onCarrierChange={changeCarrier}
          onClearAppliedFilters={clearAppliedFilters}
          onClearFilters={clearFilters}
          onCustomerChange={changeCustomer}
          onDayChange={changeDay}
          onDriverChange={changeDriver}
          onOpenDelivery={openDelivery}
          onPeek={selectDelivery}
          onScheduleViewChange={changeScheduleView}
          onSortChange={changeSort}
          onStatusChange={changeStatus}
          organizationId={organizationId}
          search={search}
        />
      </div>
    </div>
  );
}

/** The tab a view in the URL sits under; undefined keeps the default out of the URL. */
function openTab(status: DeliveryListView | undefined) {
  return status ? (boardTabOf(status) ?? undefined) : undefined;
}

/** The tab a chosen day narrows, starting from the view in the URL: its own, or Active. */
function dayTab(status: DeliveryListView): DeliveryListView {
  const tab = boardTabOf(status);

  return tab !== null && tabTakesDay(tab) ? tab : "ongoing";
}
