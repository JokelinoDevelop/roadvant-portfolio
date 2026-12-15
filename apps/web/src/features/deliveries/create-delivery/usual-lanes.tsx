import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { customersQueries } from "@/features/customers/customers.queries";
import type { CustomerLocation } from "@/features/customers/customers.types";

import { deliveryPlanningQueries } from "./delivery-planning.queries";

/** More than this is a list to read, not a shortcut. */
const MAX_LANES = 3;

type UsualLanesProps = {
  organizationId: string;
  customerId: string;
  /** Both ends of a lane, as the customer's saved places. */
  onPick: (pickup: CustomerLocation, dropoff: CustomerLocation) => void;
};

/** "Atlanta, GA", or the place's name when it has no town. */
function townOf(location: CustomerLocation) {
  return [location.city, location.region].filter(Boolean).join(", ");
}

/**
 * The lanes this customer books most, one click each: both stops filled in
 * from the customer's saved places. Only lanes between places still saved
 * are offered; a customer without any shows nothing.
 */
export function UsualLanes({
  organizationId,
  customerId,
  onPick,
}: UsualLanesProps) {
  const lanes = useQuery(
    deliveryPlanningQueries.recentLanes(organizationId, customerId)
  );

  const { data: locations = [] } = useQuery(
    customersQueries.locations(organizationId, customerId)
  );

  const saved = new Map(locations.map((location) => [location.id, location]));

  const usable = (lanes.data ?? [])
    .flatMap((lane) => {
      const pickup = saved.get(lane.pickup.customerLocationId ?? "");
      const dropoff = saved.get(lane.dropoff.customerLocationId ?? "");

      return pickup && dropoff ? [{ dropoff, pickup }] : [];
    })
    .slice(0, MAX_LANES);

  if (usable.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground text-meta mr-1">Usual lanes</span>
      {usable.map(({ pickup, dropoff }) => (
        <Button
          key={`${pickup.id}:${dropoff.id}`}
          onClick={() => onPick(pickup, dropoff)}
          size="xs"
          title={`${pickup.name} → ${dropoff.name}`}
          type="button"
          variant="outline"
        >
          {townOf(pickup) || pickup.name} → {townOf(dropoff) || dropoff.name}
        </Button>
      ))}
    </div>
  );
}
