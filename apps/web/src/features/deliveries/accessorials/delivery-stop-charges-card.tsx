import { useQuery } from "@tanstack/react-query";

import { SectionCard, SectionCardNote } from "@/components/app/section-card";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";

import type { DeliveryDetail } from "../deliveries.types";
import {
  getStopDisplayName,
  sortAndNumberStopsByPosition,
} from "../stops/stop-format";
import { AccessorialStopItem } from "./accessorial-stop-item";
import { accessorialsQueries } from "./accessorials.queries";
import { useDecideAccessorial } from "./decide-accessorial.mutation";
import { usePendingAccessorialIds } from "./use-pending-accessorial-ids";

type DeliveryStopChargesCardProps = {
  delivery: DeliveryDetail;
  /** The active organization, which keys every query on the page. */
  organizationId: string;
};

/**
 * Detention and lumper stop by stop: how long the truck waited against its
 * free time, the evidence behind it, and each charge to approve or waive.
 * Only a stop with something to review appears: a wait past its free time,
 * or a charge.
 */
export function DeliveryStopChargesCard({
  delivery,
  organizationId,
}: DeliveryStopChargesCardProps) {
  // Drafts never had a driver, so they have no recorded waits.
  const hasDriver = delivery.status !== "draft";

  const { data, error, isError, isPending, refetch } = useQuery({
    ...accessorialsQueries.delivery(organizationId, delivery.id),
    enabled: hasDriver,
  });

  const decide = useDecideAccessorial(organizationId, delivery.id);
  const pendingIds = usePendingAccessorialIds(organizationId, delivery.id);

  const shown = sortAndNumberStopsByPosition(delivery.stops).flatMap(
    ({ stop, number }) => {
      const accessorialStop = data?.stops.find(
        ({ stopId }) => stopId === stop.id
      );

      const charges =
        data?.accessorials.filter(({ stopId }) => stopId === stop.id) ?? [];

      const billable = (accessorialStop?.wait?.billableMinutes ?? 0) > 0;

      return accessorialStop && (billable || charges.length > 0)
        ? [{ accessorialStop, charges, number, stop }]
        : [];
    }
  );

  return (
    <SectionCard aria-label="Detention and lumper" title="Detention and lumper">
      {hasDriver && isPending ? (
        <Skeleton aria-label="Loading detention" className="h-5" />
      ) : null}

      {isError && !data ? (
        <DataTableError
          description="Check your connection and try loading detention and lumper again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load detention and lumper"
        />
      ) : null}

      {shown.length === 0 && !(hasDriver && isPending) && !isError ? (
        <SectionCardNote>
          No stop has waited past its free time, and there are no lumper fees.
        </SectionCardNote>
      ) : null}

      {shown.length > 0 ? (
        <ul className="divide-border-soft grid divide-y">
          {shown.map(({ accessorialStop, charges, number, stop }) => (
            <li className="py-4 first:pt-0 last:pb-0" key={stop.id}>
              <AccessorialStopItem
                deliveryId={delivery.id}
                name={`${stop.type === "pickup" ? "Pickup" : "Drop-off"} · ${getStopDisplayName(stop, number)}`}
                onDecide={(accessorialId, decision) =>
                  decide.mutate({ accessorialId, decision })
                }
                organizationId={organizationId}
                payables={charges.filter(({ party }) => party === "payable")}
                pendingIds={pendingIds}
                receivables={charges.filter(
                  ({ party }) => party === "receivable"
                )}
                stop={accessorialStop}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </SectionCard>
  );
}
