import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { ListCardTabs } from "@/components/app/list-card";
import { DataTableError } from "@/components/table/data-table-error";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import { rosterDriversQueries } from "../roster-drivers.queries";
import type {
  RosterDriverListItem,
  RosterDriverOnMap,
} from "../roster-drivers.types";
import { RosterDriverStatusChip } from "../shared/roster-driver-availability";
import { rosterDriverMapSearch } from "../shared/roster-driver-list-search";
import type { RosterDriverListSearch } from "../shared/roster-driver-list-search";
import { rosterDriverLocation } from "../shared/roster-driver-location";
import { DriversEmptyState, driverViews } from "../table/roster-drivers-table";
import { RosterDriversMapPanel } from "./roster-drivers-map-panel";

type Availability = RosterDriverListSearch["availability"];

/** Archived drivers take no loads and have no place: the map has no such tab. */
const mapViews = driverViews.flatMap(({ value, label }) =>
  value === "archived" ? [] : [{ label, value }]
);

type RosterDriversMapLayoutProps = {
  organizationId: string;
  search: RosterDriverListSearch;
  onAvailabilityChange: (availability: Availability) => void;
  onClearFilters: () => void;
};

/**
 * The roster as a map: the drivers the tab and search match in a narrow
 * list, beside a map of the same drivers. Choosing a driver on either side
 * marks them on the other and opens their card over the map.
 */
export function RosterDriversMapLayout({
  organizationId,
  search,
  onAvailabilityChange,
  onClearFilters,
}: RosterDriversMapLayoutProps) {
  // Pointed at on one side, marked on the other.
  const [pointedId, setPointedId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Picked in the list: the map goes to them, again on every pick.
  const [focus, setFocus] = useState<{ driverId: string } | null>(null);

  const list = useQuery(
    rosterDriversQueries.list(organizationId, rosterDriverMapSearch(search))
  );

  const positions = useQuery(rosterDriversQueries.positions(organizationId));

  const viewCounts = useQuery(
    rosterDriversQueries.viewCounts(organizationId, search.search)
  );

  const rows = list.data?.data;

  // The listed drivers with their place, in the list's order. Stable between
  // renders, so pointing at a row does not redraw the map's pins.
  const located = useMemo(() => {
    if (!rows || !positions.data) {
      return;
    }

    const byId = new Map(positions.data.map((driver) => [driver.id, driver]));

    return rows.flatMap((row) => byId.get(row.id) ?? []);
  }, [rows, positions.data]);

  const locatedById = new Map(located?.map((driver) => [driver.id, driver]));
  const hidden = list.data ? list.data.meta.total - list.data.data.length : 0;

  return (
    <div className="grid min-h-[560px] flex-1 gap-4 lg:min-h-0 lg:grid-cols-[30rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <section
        aria-label="Drivers"
        className="bg-card text-card-foreground shadow-card flex max-h-[32rem] min-h-0 flex-col overflow-clip rounded-2xl border lg:max-h-none"
      >
        <div className="[scrollbar-width:none] overflow-x-auto border-b px-5">
          <ListCardTabs
            items={mapViews.map((item) => ({
              ...item,
              count:
                viewCounts.data?.[item.value] ??
                (item.value === search.availability
                  ? list.data?.meta.total
                  : undefined),
            }))}
            label="Driver views"
            onValueChange={onAvailabilityChange}
            value={search.availability}
          />
        </div>
        <ScrollArea
          className="flex-1"
          onPointerLeave={() => setPointedId(null)}
        >
          {list.isPending ? (
            <div className="grid gap-2 p-5">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : null}
          {list.isError ? (
            <div className="p-4">
              <DataTableError
                description="Try loading your drivers again."
                error={list.error}
                onRetry={() => {
                  void list.refetch();
                }}
                title="Unable to load drivers"
              />
            </div>
          ) : null}
          {rows?.length === 0 ? (
            <DriversEmptyState
              onClearFilters={onClearFilters}
              search={rosterDriverMapSearch(search)}
            />
          ) : null}
          {rows && rows.length > 0 ? (
            <ul aria-label="Drivers" className="divide-border-soft divide-y">
              {rows.map((driver) => (
                <li key={driver.id}>
                  <DriverRow
                    driver={driver}
                    located={locatedById.get(driver.id)}
                    marked={driver.id === pointedId}
                    onPoint={() => setPointedId(driver.id)}
                    onSelect={() => {
                      setSelectedId(driver.id);
                      setFocus({ driverId: driver.id });
                    }}
                    selected={driver.id === selectedId}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </ScrollArea>
        {hidden > 0 ? (
          <p className="text-muted-foreground border-t px-5 py-3 text-xs">
            Showing the first {list.data?.data.length} drivers. Search to find
            the other {hidden}.
          </p>
        ) : null}
      </section>
      <RosterDriversMapPanel
        className="min-h-[560px] lg:min-h-0"
        drivers={located}
        focus={focus}
        onPoint={setPointedId}
        onSelect={setSelectedId}
        pointedId={pointedId}
        selectedId={selectedId}
      />
    </div>
  );
}

type DriverRowProps = {
  driver: RosterDriverListItem;
  /** The driver's place; undefined until the positions arrive. */
  located: RosterDriverOnMap | undefined;
  selected: boolean;
  /** Pointed at on the map. */
  marked: boolean;
  onSelect: () => void;
  onPoint: () => void;
};

/** A driver beside the map: who, what they are doing and where they are. */
function DriverRow({
  driver,
  located,
  selected,
  marked,
  onSelect,
  onPoint,
}: DriverRowProps) {
  const place = located ? rosterDriverLocation(located).place : null;

  return (
    <button
      aria-pressed={selected}
      className={cn(
        "hover:bg-wash focus-visible:outline-ring relative flex w-full items-center gap-3 px-5 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2",
        marked && "bg-wash",
        selected &&
          "bg-selected hover:bg-selected before:bg-info before:absolute before:inset-y-0 before:left-0 before:w-0.5"
      )}
      onClick={onSelect}
      onFocus={onPoint}
      onPointerEnter={onPoint}
      type="button"
    >
      <Avatar>
        <AvatarFallback>{getInitials(driver.name)}</AvatarFallback>
      </Avatar>
      <span className="grid min-w-0 flex-1 gap-px">
        <span className="truncate font-medium">{driver.name}</span>
        <span className="text-muted-foreground text-meta truncate">
          {located && !place ? "No known location" : place}
        </span>
      </span>
      <RosterDriverStatusChip
        archived={false}
        availability={driver.availability}
      />
    </button>
  );
}
