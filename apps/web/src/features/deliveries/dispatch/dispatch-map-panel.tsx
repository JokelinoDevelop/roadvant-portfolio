import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { LiveIndicator } from "@/components/app/live-indicator";
import {
  MapLegendDot,
  MapPanel,
  MapPanelLayers,
} from "@/components/app/map-panel";
import { Button } from "@/components/ui/button";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useMapZones } from "@/features/zones/use-map-zones";
import { useNow } from "@/hooks/use-now";

import type { BoardRoute } from "../board/board-route";
import { DeliveryBoard } from "../board/delivery-board";
import { deliveriesQueries } from "../deliveries.queries";
import type { LivePositionsSearch } from "../shared/delivery-list-search";
import { formatWindowDuration } from "../shared/delivery-window-state";

type MapLayer = "trucks" | "zones";

/** The floating card's width and inset in MapPanel, plus a gap. */
const FLOATING_CARD_COVER_PX = 412;

const layerOptions = [
  { label: "Trucks", value: "trucks" },
  { label: "Zones", value: "zones" },
] as const satisfies readonly { label: string; value: MapLayer }[];

type DispatchMapPanelProps = {
  organizationId: string;
  search: LivePositionsSearch;
  selectedId: string | null;
  /** The selected load's stops, drawn as a line in its time state. */
  route: BoardRoute | null;
  highlightedId: string | null;
  /** A truck or stop was chosen; null clears the selection. */
  onSelect: (deliveryId: string | null) => void;
  onHover: (deliveryId: string | null) => void;
  /** The selected load's card, floating over the map's top left. */
  floatingCard?: ReactNode;
  /**
   * The loads the view selects, for a note on how many have no truck
   * reporting; omitted where the note does not fit.
   */
  loadCount?: number;
  className?: string;
};

/**
 * The live map in its navy frame: what it shows in the legend, when it last
 * refreshed and the Zones layer in the footer.
 */
export function DispatchMapPanel({
  organizationId,
  search,
  selectedId,
  route,
  highlightedId,
  onSelect,
  onHover,
  floatingCard,
  loadCount,
  className,
}: DispatchMapPanelProps) {
  const { data, dataUpdatedAt } = useQuery(
    deliveriesQueries.livePositions(organizationId, search)
  );

  const mapZones = useMapZones(organizationId);
  // Trucks sharing one pin that no zoom parts, listed to choose from.
  const [groupIds, setGroupIds] = useState<readonly string[] | null>(null);

  const group =
    floatingCard || !groupIds
      ? []
      : (data?.data ?? []).filter(({ deliveryId }) =>
          groupIds.includes(deliveryId)
        );

  const overlay =
    floatingCard ??
    (group.length > 0 ? (
      <TruckGroup
        onClose={() => setGroupIds(null)}
        onSelect={onSelect}
        trucks={group}
      />
    ) : null);

  const untrackedCount =
    loadCount === undefined || !data ? 0 : loadCount - data.data.length;

  return (
    <MapPanel
      className={className}
      overlay={overlay}
      footer={
        <>
          <UpdatedAgo updatedAt={data ? dataUpdatedAt : null} />
          <MapPanelLayers
            aria-label="Map layers"
            onValueChange={(layer) =>
              mapZones.handleVisibleChange(layer === "zones")
            }
            options={layerOptions}
            value={mapZones.visible ? "zones" : "trucks"}
          />
        </>
      }
      legend={data ? <MapLegend positions={data.data} /> : null}
    >
      <div className="absolute inset-0">
        <DeliveryBoard
          coveredLeftPx={overlay ? FLOATING_CARD_COVER_PX : 0}
          highlightedId={highlightedId}
          onHover={onHover}
          onSelect={onSelect}
          onSelectGroup={(ids) => {
            onSelect(null);
            setGroupIds(ids);
          }}
          organizationId={organizationId}
          route={route}
          search={search}
          selectedId={selectedId}
          showZones={mapZones.visible}
          zones={mapZones.zones}
        />
      </div>
      {untrackedCount > 0 ? (
        // Above the map's attribution, which holds the bottom right corner.
        <p className="bg-map-overlay text-map-foreground absolute right-3.5 bottom-9 z-10 max-w-[calc(100%-1.75rem)] rounded-md border border-white/16 px-3 py-2 text-xs backdrop-blur-sm">
          {untrackedCount === 1
            ? "1 load has no truck reporting yet"
            : `${untrackedCount} loads have no truck reporting yet`}
        </p>
      ) : null}
    </MapPanel>
  );
}

type TruckGroupProps = {
  trucks: readonly { deliveryId: string; loadNumber: string }[];
  onSelect: (deliveryId: string) => void;
  onClose: () => void;
};

/** The trucks behind one shared pin, to pick one from. */
function TruckGroup({ trucks, onSelect, onClose }: TruckGroupProps) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold">{trucks.length} trucks here</h3>
        <Button
          aria-label="Close the list of trucks here"
          onClick={onClose}
          size="icon-sm"
          variant="ghost"
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <ul className="-mx-2 grid">
        {trucks.map((truck) => (
          <li key={truck.deliveryId}>
            <button
              className="hover:bg-wash focus-visible:outline-ring flex w-full items-center rounded-md px-2 py-1.5 text-left font-mono font-medium focus-visible:outline-2"
              onClick={() => onSelect(truck.deliveryId)}
              type="button"
            >
              {truck.loadNumber}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type LivePosition = { capturedAt: string };

type MapLegendProps = { positions: readonly LivePosition[] };

/** Live, how many trucks report, and what their colours mean. */
function MapLegend({ positions }: MapLegendProps) {
  const timeZone = useOrganizationTimeZone();

  if (positions.length === 0) {
    return <b>No trucks reporting</b>;
  }

  let latestAt = "";

  // ISO instants in UTC sort as text.
  for (const { capturedAt } of positions) {
    if (capturedAt > latestAt) {
      latestAt = capturedAt;
    }
  }

  return (
    <>
      <LiveIndicator surface="dark" timeZone={timeZone} updatedAt={latestAt} />
      <b>
        {positions.length} {positions.length === 1 ? "truck" : "trucks"}
      </b>
      <span className="inline-flex items-center gap-1.5">
        <MapLegendDot tone="on-time" />
        Moving
      </span>
      <span className="inline-flex items-center gap-1.5">
        <MapLegendDot tone="stale" />
        Quiet 15 m+
      </span>
    </>
  );
}

type UpdatedAgoProps = { updatedAt: number | null };

function UpdatedAgo({ updatedAt }: UpdatedAgoProps) {
  const now = useNow(10_000);

  if (updatedAt === null || now === null) {
    return <span />;
  }

  const ageMs = now - updatedAt;

  return (
    <span>
      Updated{" "}
      {ageMs < 60_000
        ? `${Math.max(0, Math.round(ageMs / 1000))}s`
        : formatWindowDuration(ageMs, "floor")}{" "}
      ago
    </span>
  );
}
