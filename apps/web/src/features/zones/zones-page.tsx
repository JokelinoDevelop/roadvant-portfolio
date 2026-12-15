import { useQuery } from "@tanstack/react-query";
import { ClientOnly } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { EmptyState } from "@/components/app/empty-state";
import { MapLegendDot, MapPanel } from "@/components/app/map-panel";
import { RecordHeading } from "@/components/app/record-heading";
import { TopBar } from "@/components/app/top-bar";
import { useDialogState } from "@/components/app/use-dialog-state";
import type { MapView } from "@/components/map/place-picker.client";
import { DataTableError } from "@/components/table/data-table-error";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";

import { useSetZoneArchived } from "./archive-zone/set-zone-archived.mutation";
import { DeleteZoneDialog } from "./delete-zone/delete-zone-dialog";
import { ZoneEditor } from "./save-zone/zone-editor";
import { ZONE_KIND_ITEMS, zoneKindLegendTone } from "./shared/zone-kinds";
import { useZoneTrucks } from "./use-zone-trucks";
import { trucksCount, ZoneDetails, ZonesList } from "./zones-list";
import { zonesQueries } from "./zones.queries";
import type { Zone, ZoneTruck } from "./zones.types";

// MapLibre needs WebGL and `window`: browser only, on demand.
const ZonesOverviewMap = lazy(() => import("./zones-overview-map.client"));

/** The contiguous United States, where a first zone is most likely. */
const DEFAULT_VIEW: MapView = { center: [-96.5, 38.5], zoom: 3.5 };

const NO_ZONES: Zone[] = [];

/** Trucks move in and out of zones: the page checks again every minute. */
const TRUCKS_REFRESH_MS = 60_000;

function zonesListQuery(organizationId: string) {
  return {
    ...zonesQueries.list(organizationId, true),
    refetchInterval: TRUCKS_REFRESH_MS,
  };
}

type ZonesView = "active" | "archived";

/** What the left card shows: the list, or a zone being added or edited. */
type ZonesMode = { editing: false } | { editing: true; zone: Zone | null };

type ZonesPageProps = {
  organizationId: string;
  canManage: boolean;
};

/** Where a new zone's map starts: near the company's other zones, if any. */
function initialViewFor(zones: readonly Zone[]): MapView {
  const [first] = zones;

  return first
    ? { center: [first.center.longitude, first.center.latitude], zoom: 11 }
    : DEFAULT_VIEW;
}

function zonesCount(count: number) {
  return count === 1 ? "1 zone" : `${count} zones`;
}

/**
 * The company's zones: a list with the selected zone's details beside the
 * map. Adding or editing a zone swaps the list for the zone's fields
 * and the map for one to place and shape it.
 */
export function ZonesPage({ organizationId, canManage }: ZonesPageProps) {
  const [view, setView] = useState<ZonesView>("active");
  const [mode, setMode] = useState<ZonesMode>({ editing: false });
  const [pickedId, setPickedId] = useState<string | null>(null);
  const query = useQuery(zonesListQuery(organizationId));

  const activeZones = (query.data ?? NO_ZONES).filter(
    (zone) => zone.archivedAt === null
  );

  function startEditing(zone: Zone | null) {
    // The zone being edited is the one to come back to, saved or not, even
    // when it was only selected by being first in the list.
    if (zone) {
      setPickedId(zone.id);
    }

    setMode({ editing: true, zone });
  }

  return (
    // On a wide screen the page is exactly the window: the list scrolls in
    // its card, so the wheel never has to cross the map, which zooms on it.
    <div className="bg-muted flex min-h-full flex-col lg:h-full lg:min-h-0">
      <TopBar />
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pt-5 pb-8 md:px-6 lg:pb-5">
        <RecordHeading
          actions={
            // The form has its own Cancel; a dead button beside it says nothing.
            canManage && !mode.editing ? (
              <Button onClick={() => startEditing(null)}>
                <Plus aria-hidden="true" />
                Add zone
              </Button>
            ) : null
          }
          meta={headingMeta(mode, query.isSuccess ? activeZones : null)}
          title="Zones"
        />
        {mode.editing ? (
          <ZoneEditor
            initialView={initialViewFor(mode.zone ? [mode.zone] : activeZones)}
            onDone={(savedZoneId) => {
              if (savedZoneId) {
                setView("active");
                setPickedId(savedZoneId);
              }

              setMode({ editing: false });
            }}
            organizationId={organizationId}
            zone={mode.zone}
          />
        ) : (
          <ZonesBrowser
            canManage={canManage}
            onEdit={startEditing}
            onPick={setPickedId}
            onViewChange={setView}
            organizationId={organizationId}
            pickedId={pickedId}
            view={view}
          />
        )}
      </div>
    </div>
  );
}

/**
 * The line over the title: how many zones and trucks inside them, or what is
 * being done to one.
 */
function headingMeta(mode: ZonesMode, activeZones: readonly Zone[] | null) {
  if (mode.editing) {
    return mode.zone ? "Editing a zone" : "Adding a zone";
  }

  // Loading, or none yet: the empty list says so, so this says what zones are.
  if (activeZones === null || activeZones.length === 0) {
    return "Yards, rest areas and places to avoid";
  }

  const trucks = activeZones.reduce(
    (total, zone) => total + zone.trucksInside.length,
    0
  );

  return trucks === 0
    ? zonesCount(activeZones.length)
    : `${zonesCount(activeZones.length)} · ${trucksCount(trucks)} inside right now`;
}

type ZonesBrowserProps = {
  organizationId: string;
  canManage: boolean;
  view: ZonesView;
  onViewChange: (view: ZonesView) => void;
  pickedId: string | null;
  onPick: (zoneId: string) => void;
  /** Opens the editor for a zone, or for a new one. */
  onEdit: (zone: Zone | null) => void;
};

/** The list card, Active or Archived, beside the map of the same zones. */
function ZonesBrowser({
  organizationId,
  canManage,
  view,
  onViewChange,
  pickedId,
  onPick,
  onEdit,
}: ZonesBrowserProps) {
  const setZoneArchived = useSetZoneArchived(organizationId);
  const deleteDialog = useDialogState<Zone>();
  const query = useQuery(zonesListQuery(organizationId));
  const allZones = query.data ?? NO_ZONES;
  const activeZones = allZones.filter((zone) => zone.archivedAt === null);
  const archivedZones = allZones.filter((zone) => zone.archivedAt !== null);
  const zones = view === "archived" ? archivedZones : activeZones;
  // The picked zone while it is in view, else the first one.
  const selected = zones.find((zone) => zone.id === pickedId) ?? zones[0];
  const trucksInside = useZoneTrucks(organizationId, selected);

  if (query.isError) {
    return (
      <DataTableError
        description="Try loading the zones again."
        error={query.error}
        onRetry={() => {
          void query.refetch();
        }}
        title="Unable to load zones"
      />
    );
  }

  return (
    <>
      <div className="grid min-h-[560px] flex-1 gap-4 lg:min-h-0 lg:grid-cols-[25rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <section
          aria-label="Company zones"
          className="bg-card text-card-foreground shadow-card flex min-h-0 flex-col rounded-2xl border"
        >
          <ZonesTabs
            counts={
              query.isSuccess
                ? { active: activeZones.length, archived: archivedZones.length }
                : null
            }
            onValueChange={onViewChange}
            value={view}
          />
          <ScrollArea className="flex-1">
            {query.isPending ? (
              <div className="grid gap-2 p-5">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : null}
            {query.isSuccess && zones.length === 0 ? (
              <ZonesEmptyState
                archived={view === "archived"}
                canManage={canManage}
                onAdd={() => onEdit(null)}
              />
            ) : null}
            {zones.length > 0 ? (
              <ZonesList
                onSelect={(zone) => onPick(zone.id)}
                selectedId={selected?.id ?? null}
                zones={zones}
              />
            ) : null}
          </ScrollArea>
          {selected ? (
            <ZoneDetails
              canManage={canManage}
              onEdit={onEdit}
              onDelete={(zone) => deleteDialog.show(zone)}
              onSetArchived={(zone, archived) => {
                setZoneArchived.mutate({ zoneId: zone.id, archived });
              }}
              pending={setZoneArchived.isPending}
              zone={selected}
            />
          ) : null}
        </section>
        <ZonesMapPanel
          focusOnLoad={pickedId !== null && selected?.id === pickedId}
          onSelect={onPick}
          selectedId={selected?.id ?? null}
          trucks={trucksInside}
          zones={zones}
        />
      </div>
      {deleteDialog.payload ? (
        <DeleteZoneDialog
          onOpenChange={(open) => {
            if (!open) {
              deleteDialog.hide();
            }
          }}
          onOpenChangeComplete={deleteDialog.handleTransitionComplete}
          open={deleteDialog.open}
          organizationId={organizationId}
          zone={deleteDialog.payload}
        />
      ) : null}
    </>
  );
}

type ZonesTabsProps = {
  value: ZonesView;
  counts: Record<ZonesView, number> | null;
  onValueChange: (view: ZonesView) => void;
};

function ZonesTabs({ value, counts, onValueChange }: ZonesTabsProps) {
  return (
    <div className="border-b px-5">
      <Tabs value={value}>
        <TabsList aria-label="Zone views" variant="line">
          <TabsTrigger onClick={() => onValueChange("active")} value="active">
            Active {counts ? <TabsCount>{counts.active}</TabsCount> : null}
          </TabsTrigger>
          <TabsTrigger
            onClick={() => onValueChange("archived")}
            value="archived"
          >
            Archived {counts ? <TabsCount>{counts.archived}</TabsCount> : null}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}

type ZonesEmptyStateProps = {
  archived: boolean;
  canManage: boolean;
  onAdd: () => void;
};

function ZonesEmptyState({ archived, canManage, onAdd }: ZonesEmptyStateProps) {
  if (archived) {
    return (
      <EmptyState
        description="Archived zones appear here and can be restored."
        illustration="no-results"
        title="No archived zones"
      />
    );
  }

  return (
    <EmptyState
      action={
        canManage ? (
          <Button onClick={onAdd}>
            <Plus aria-hidden="true" />
            Add your first zone
          </Button>
        ) : null
      }
      description="Zones let you know when a truck enters a yard or a restricted area."
      illustration="no-requests"
      title="No zones yet"
    />
  );
}

type ZonesMapPanelProps = {
  zones: readonly Zone[];
  selectedId: string | null;
  onSelect: (zoneId: string) => void;
  /** Opens the map on the selected zone: it was chosen, not just first. */
  focusOnLoad: boolean;
  trucks: readonly ZoneTruck[];
};

/** The map of the zones in view, with how many and what the colours mean. */
function ZonesMapPanel({
  zones,
  selectedId,
  onSelect,
  focusOnLoad,
  trucks,
}: ZonesMapPanelProps) {
  const theme = useResolvedTheme();

  const kinds = ZONE_KIND_ITEMS.filter(({ value }) =>
    zones.some((zone) => zone.kind === value)
  );

  const placeholder = <div className="h-full w-full" />;

  return (
    <MapPanel
      className="min-h-[560px] lg:min-h-0"
      footer={
        zones.length === 0 ? (
          <>
            <span />
            <span>Zones you add appear here</span>
          </>
        ) : null
      }
      legend={
        zones.length === 0 ? null : (
          <>
            <b>{zonesCount(zones.length)}</b>
            {kinds.map(({ value, label }) => (
              <span className="inline-flex items-center gap-1.5" key={value}>
                <MapLegendDot tone={zoneKindLegendTone[value]} />
                {label}
              </span>
            ))}
          </>
        )
      }
    >
      <div className="absolute inset-0">
        <ClientOnly fallback={placeholder}>
          <ErrorBoundary fallback={placeholder}>
            <Suspense fallback={placeholder}>
              <ZonesOverviewMap
                key={theme}
                focusOnLoad={focusOnLoad}
                onSelect={onSelect}
                selectedId={selectedId}
                trucks={trucks}
                zones={zones}
              />
            </Suspense>
          </ErrorBoundary>
        </ClientOnly>
      </div>
    </MapPanel>
  );
}
