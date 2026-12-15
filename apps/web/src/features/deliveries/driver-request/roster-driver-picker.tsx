import { useQuery } from "@tanstack/react-query";
import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  RosterDriverCandidateList,
  RosterDriverCandidateListSkeleton,
} from "@/features/roster-drivers/candidates/roster-driver-candidate-list";
import { rosterDriverCandidatesQueries } from "@/features/roster-drivers/candidates/roster-driver-candidates.queries";
import type { RosterDriverListItem } from "@/features/roster-drivers/roster-drivers.types";
import { availabilityLabels } from "@/features/roster-drivers/shared/roster-driver-availability";
import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";
import { cn } from "@/lib/utils";

// MapLibre needs WebGL, workers and `window`: browser only, loaded when opened.
const RosterDriverCandidatesMap = lazy(
  () =>
    import("@/features/roster-drivers/candidates/roster-driver-candidates-map.client")
);

type PickerView = "list" | "map";

type RosterDriverPickerProps = {
  organizationId: string;
  /** The load being offered; its first pickup is what drivers are ranked for. */
  deliveryId: string;
  /** The organization's current (unarchived) drivers, for the unranked list. */
  drivers: RosterDriverListItem[];
  /** The picked driver, or "" while nobody is. */
  selectedId: string;
  /** The load's current driver when archived: they can't be given it again. */
  archivedDriverName?: string;
  onSelect: (rosterDriverId: string) => void;
  disabled: boolean;
  /**
   * Inside a card opened from a row, which already says what is picked: no
   * visible label, no map, and a shorter list.
   */
  inCard?: boolean;
};

/**
 * Picks one of the organization's own drivers, free ones first and then by
 * who is nearest the pickup. Picking one puts them on the load. Ranking
 * never blocks assignment: while it loads the list keeps its height, and
 * when it fails or the pickup is not located the drivers are listed by name.
 */
export function RosterDriverPicker({
  organizationId,
  deliveryId,
  drivers,
  selectedId,
  archivedDriverName,
  onSelect,
  disabled,
  inCard = false,
}: RosterDriverPickerProps) {
  const [view, setView] = useState<PickerView>("list");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const theme = useResolvedTheme();

  const candidates = useQuery(
    rosterDriverCandidatesQueries.forPickup(organizationId, { deliveryId })
  );

  const ranked = candidates.data?.pickup ? candidates.data : null;
  const pickup = ranked?.pickup ?? null;

  return (
    <Field>
      <div
        className={cn(
          "flex items-center justify-between gap-2",
          inCard && "sr-only"
        )}
      >
        <FieldLabel htmlFor="roster-driver">Driver</FieldLabel>
        {ranked && !inCard ? (
          <ToggleGroup
            aria-label="Show drivers as"
            className="hidden sm:inline-flex"
            onValueChange={([next]) => {
              if (next === "list" || next === "map") {
                setView(next);
              }
            }}
            size="sm"
            value={[view]}
            variant="segmented"
          >
            <ToggleGroupItem value="list">List</ToggleGroupItem>
            <ToggleGroupItem value="map">Map</ToggleGroupItem>
          </ToggleGroup>
        ) : null}
      </div>
      {candidates.isPending ? <RosterDriverCandidateListSkeleton /> : null}
      {ranked && pickup ? (
        <>
          {view === "map" ? (
            <div className="bg-muted hidden h-[min(14rem,28vh)] overflow-hidden rounded-lg border sm:block">
              <ClientOnly fallback={<MapLoading />}>
                <ErrorBoundary
                  fallback={
                    <p className="text-muted-foreground p-4 text-center text-xs">
                      The map couldn&apos;t load. Use the list instead.
                    </p>
                  }
                >
                  <Suspense fallback={<MapLoading />}>
                    <RosterDriverCandidatesMap
                      candidates={ranked.data}
                      highlightedId={highlightedId}
                      // The map reads its paint from the theme when it is created.
                      key={theme}
                      onHighlight={setHighlightedId}
                      onSelect={(rosterDriverId) => {
                        // Picking stays closed while a send is pending.
                        if (!disabled) {
                          onSelect(rosterDriverId);
                        }
                      }}
                      pickup={pickup}
                      selectedId={selectedId}
                    />
                  </Suspense>
                </ErrorBoundary>
              </ClientOnly>
            </div>
          ) : null}
          <RosterDriverCandidateList
            candidates={ranked.data}
            compact={view === "map"}
            inCard={inCard}
            disabled={disabled}
            highlightedId={highlightedId}
            onHighlight={setHighlightedId}
            onSelect={onSelect}
            selectedId={selectedId}
          />
        </>
      ) : null}
      {!candidates.isPending && !ranked ? (
        <>
          <UnrankedRosterDriverSelect
            disabled={disabled}
            drivers={drivers}
            onSelect={onSelect}
            selectedId={selectedId}
          />
          <FieldDescription>
            {candidates.isError
              ? "Drivers couldn't be ranked right now, so they are listed by name."
              : "Ranking appears once the pickup address is located."}
          </FieldDescription>
        </>
      ) : null}
      {archivedDriverName ? (
        <FieldDescription>
          {archivedDriverName} is archived. Choose another driver.
        </FieldDescription>
      ) : null}
      {drivers.length === 0 ? (
        <FieldDescription>
          No drivers on your roster yet. Add them on the Drivers page.
        </FieldDescription>
      ) : null}
    </Field>
  );
}

type UnrankedRosterDriverSelectProps = Pick<
  RosterDriverPickerProps,
  "drivers" | "selectedId" | "onSelect" | "disabled"
>;

/** The drivers by name, showing who is free: the picker without ranking. */
function UnrankedRosterDriverSelect({
  drivers,
  selectedId,
  onSelect,
  disabled,
}: UnrankedRosterDriverSelectProps) {
  const items = drivers.map((driver) => ({
    label: driverLabel(driver),
    value: driver.id,
  }));

  return (
    <Select
      disabled={disabled}
      items={items}
      onValueChange={(value) => {
        onSelect(drivers.find((driver) => driver.id === value)?.id ?? "");
      }}
      value={selectedId || null}
    >
      <SelectTrigger className="w-full" id="roster-driver">
        <SelectValue placeholder="Choose a driver" />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** "Maya Patel · Free" or "Maya Patel · On a load (CRF-10542)". */
function driverLabel(driver: RosterDriverListItem) {
  const { status, delivery } = driver.availability;
  const state = availabilityLabels[status];

  return `${driver.name} · ${delivery ? `${state} (${delivery.loadNumber})` : state}`;
}

function MapLoading() {
  return (
    <output
      aria-label="Loading map"
      className="bg-muted block size-full animate-pulse"
    />
  );
}
