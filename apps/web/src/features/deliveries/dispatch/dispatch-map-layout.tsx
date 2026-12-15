import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useIsMobileOnceKnown } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

import { deliveriesQueries } from "../deliveries.queries";
import type { DeliveryListItem } from "../deliveries.types";
import { deliveryQuickActions } from "../table/deliveries-quick-actions";
import { useDeliveryCommandActions } from "../table/use-delivery-command-actions";
import { useDeliveryListKeyboard } from "../table/use-delivery-list-keyboard";
import type { DispatchListProps } from "./dispatch-list";
import { DispatchLoadCard } from "./dispatch-load-card";
import { DispatchMapList } from "./dispatch-map-list";
import { DispatchMapPanel } from "./dispatch-map-panel";
import { useSelectedRoute } from "./use-selected-route";

type DispatchMapLayoutProps = Pick<
  DispatchListProps,
  | "organizationId"
  | "search"
  | "hasFilters"
  | "rows"
  | "listQuery"
  | "handlers"
  | "onRunAction"
  | "onDuplicate"
>;

/**
 * The board as a map: the loads the tab and search match in a narrow list,
 * beside a map of the same loads' trucks. Choosing a load on either side
 * marks it on the other, draws its route and opens its card beside the map.
 * The selection is in the URL, so it survives opening the load and coming
 * back.
 */
export function DispatchMapLayout({
  organizationId,
  search,
  hasFilters,
  rows,
  listQuery,
  handlers,
  onRunAction,
  onDuplicate,
}: DispatchMapLayoutProps) {
  const { onOpenDelivery, onPeek } = handlers;
  const queryClient = useQueryClient();
  // The load pointed at on the other half of the board: card ↔ truck.
  const [pointedId, setPointedId] = useState<string | null>(null);

  useDeliveryListKeyboard({
    onOpen: onOpenDelivery,
    onPeek,
    onRecordArrival: (row) => {
      if (
        deliveryQuickActions(row).some(
          ({ action }) => action === "record_arrival"
        )
      ) {
        onRunAction("record_arrival", row);
      }
    },
    peekId: search.peek,
    rows,
  });

  const selectedRow = rows.find((row) => row.id === search.peek);

  useDeliveryCommandActions({
    peekedRow: selectedRow,
    runAction: onRunAction,
    showDuplicate: onDuplicate,
  });

  const selectedRoute = useSelectedRoute(organizationId, selectedRow);
  const isPhone = useIsMobileOnceKnown();

  function pointAt(row: DeliveryListItem) {
    setPointedId(row.id);

    // The selected load's card and route read the load's details.
    void queryClient.prefetchQuery(
      deliveriesQueries.detail(organizationId, row.id)
    );
  }

  const loadCard = selectedRow ? (
    <DispatchLoadCard
      onAction={onRunAction}
      onClose={() => onPeek()}
      onOpen={() => onOpenDelivery(selectedRow.id)}
      organizationId={organizationId}
      row={selectedRow}
      search={search}
    />
  ) : null;

  return (
    // On a phone the map takes the width; the List switch is the list.
    <div
      className={cn(
        "grid min-h-[560px] flex-1 gap-4 lg:min-h-0 lg:grid-cols-[30rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]",
        loadCard && "min-[112rem]:grid-cols-[30rem_24rem_minmax(0,1fr)]"
      )}
    >
      {/* The selected load takes the list's place until there is room for both. */}
      <div
        className={cn(
          "contents max-md:hidden",
          loadCard && "max-[112rem]:hidden"
        )}
      >
        <DispatchMapList
          handlers={handlers}
          hasFilters={hasFilters}
          listQuery={listQuery}
          onPointLeave={() => setPointedId(null)}
          onRowHover={pointAt}
          onRunAction={onRunAction}
          organizationId={organizationId}
          pointedId={pointedId}
          rows={rows}
          search={search}
        />
      </div>
      {loadCard ? (
        <section
          aria-label="Selected load"
          className="bg-card text-card-foreground shadow-card flex min-w-0 flex-col overflow-clip rounded-2xl border max-md:hidden lg:min-h-0"
        >
          <div className="shrink-0 border-b px-3 py-2 min-[112rem]:hidden">
            <Button onClick={() => onPeek()} size="sm" variant="ghost">
              <ArrowLeft aria-hidden="true" />
              Back to loads
            </Button>
          </div>
          <ScrollArea>
            <div className="p-4">{loadCard}</div>
          </ScrollArea>
        </section>
      ) : null}
      <DispatchMapPanel
        className="min-h-[560px] lg:min-h-0"
        // A phone has no column to dock it in: there it floats over the map.
        floatingCard={isPhone ? loadCard : null}
        highlightedId={pointedId ?? search.peek ?? null}
        loadCount={listQuery.data?.meta.total}
        onHover={setPointedId}
        onSelect={(deliveryId) => onPeek(deliveryId ?? undefined)}
        organizationId={organizationId}
        route={selectedRoute}
        search={search}
        selectedId={search.peek ?? null}
      />
    </div>
  );
}
