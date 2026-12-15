import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";

import { useCommandMenuActions } from "@/components/app/command-menu";
import type { CommandMenuAction } from "@/components/app/command-menu";
import { LayoutSwitch } from "@/components/app/layout-switch";
import type { ListLayout } from "@/components/app/layout-switch";
import { listPageClasses } from "@/components/app/list-card";
import { ListPageHeader } from "@/components/app/list-page-header";
import { TopBar } from "@/components/app/top-bar";
import { TableSearch } from "@/components/table/table-search";
import { Button } from "@/components/ui/button";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { CreateRosterDriverDialog } from "./create-roster-driver/create-roster-driver-dialog";
import { RosterDriversMapLayout } from "./map/roster-drivers-map-layout";
import { rosterDriversQueries } from "./roster-drivers.queries";
import { availabilityLabels } from "./shared/roster-driver-availability";
import { rosterDriverMapSearch } from "./shared/roster-driver-list-search";
import type { RosterDriverListSearch } from "./shared/roster-driver-list-search";
import { RosterDriversTable } from "./table/roster-drivers-table";
import type { DriverView } from "./table/roster-drivers-table";

type RosterDriversPageProps = {
  organizationId: string;
};

/**
 * The organization's own drivers and what each is doing now: as a table, or
 * as a map with the same drivers listed beside it.
 */
export function RosterDriversPage({ organizationId }: RosterDriversPageProps) {
  const search = useSearch({ from: "/_protected/drivers/" });
  const navigate = useNavigate({ from: "/drivers/" });
  const [creating, setCreating] = useState(false);

  const canAddDrivers = useOrganizationPermission({ rosterDriver: ["create"] });

  const commandActions = useMemo<CommandMenuAction[]>(
    () =>
      canAddDrivers
        ? [
            {
              icon: <Plus />,
              id: "roster-drivers:create",
              label: "Add driver",
              onSelect: () => setCreating(true),
            },
          ]
        : [],
    [canAddDrivers]
  );

  useCommandMenuActions(commandActions);

  const onMap = search.layout === "map";

  // The map has no archive: it lists current drivers whatever the URL says.
  const view: DriverView =
    search.archived && !onMap ? "archived" : search.availability;

  function showView(next: DriverView) {
    void navigate({
      search: (previous) => ({
        ...previous,
        archived: next === "archived",
        // Archived drivers take no loads, so availability does not apply.
        availability: next === "archived" ? "all" : next,
        page: 1,
      }),
    });
  }

  function showLayout(layout: ListLayout) {
    void navigate({
      search: (previous) => ({
        ...previous,
        // Archived drivers have no place on a map.
        archived: layout === "map" ? false : previous.archived,
        layout,
        page: 1,
      }),
    });
  }

  function clearFilters() {
    void navigate({
      search: (previous) => ({
        ...previous,
        availability: "all",
        page: 1,
        search: "",
      }),
    });
  }

  return (
    // On a wide screen the page is exactly the window in both layouts: the
    // drivers scroll in their card, so the wheel never has to cross the map.
    <div className={listPageClasses.page}>
      <TopBar />
      <CreateRosterDriverDialog
        key={`create-${organizationId}`}
        organizationId={organizationId}
        open={creating}
        onOpenChange={setCreating}
        // Straight to their page, where home base and notes go in.
        onCreated={(driver) => {
          void navigate({
            params: { rosterDriverId: driver.id },
            to: "/drivers/$rosterDriverId",
          });
        }}
      />
      <div className={listPageClasses.body}>
        <ListPageHeader
          eyebrow={
            <DriversCount
              organizationId={organizationId}
              search={onMap ? rosterDriverMapSearch(search) : search}
            />
          }
          title="Drivers"
        >
          <LayoutSwitch onValueChange={showLayout} value={search.layout} />
          <TableSearch
            className="sm:w-80"
            placeholder="Filter by name, email or truck…"
          />
          {canAddDrivers ? (
            <Button onClick={() => setCreating(true)} type="button">
              <UserPlus aria-hidden="true" />
              Add driver
            </Button>
          ) : null}
        </ListPageHeader>
        {onMap ? (
          <RosterDriversMapLayout
            key={`map-${organizationId}`}
            onAvailabilityChange={showView}
            onClearFilters={clearFilters}
            organizationId={organizationId}
            search={search}
          />
        ) : (
          <RosterDriversTable
            key={`table-${organizationId}`}
            onAdd={canAddDrivers ? () => setCreating(true) : undefined}
            onClearFilters={clearFilters}
            onViewChange={showView}
            organizationId={organizationId}
            search={search}
            view={view}
          />
        )}
      </div>
    </div>
  );
}

type DriversCountProps = {
  organizationId: string;
  search: RosterDriverListSearch;
};

/** "5 drivers", "2 on a load": the list's own total, once it is known. */
function DriversCount({ organizationId, search }: DriversCountProps) {
  const { data } = useQuery(rosterDriversQueries.list(organizationId, search));

  if (!data) {
    return null;
  }

  const { total } = data.meta;
  const drivers = total === 1 ? "1 driver" : `${total} drivers`;

  if (search.archived) {
    return `${drivers} archived`;
  }

  if (search.availability === "all") {
    return drivers;
  }

  return `${drivers} · ${availabilityLabels[search.availability].toLowerCase()}`;
}
