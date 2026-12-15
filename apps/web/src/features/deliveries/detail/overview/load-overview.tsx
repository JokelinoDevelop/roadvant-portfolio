import type { DeliveryDetail } from "../../deliveries.types";
import type { StopEditors } from "../../stops/stop-editors";
import { DeliveryTrackingCard } from "../../tracking/delivery-tracking-card";
import { DeliveryFacts } from "../facts/delivery-facts";
import type { LoadDialogs } from "../load-actions/load-dialogs";
import type { NextStep, NumberedStop } from "../next-step/next-step";
import { LoadStopsCard } from "./load-stops-card";

type LoadOverviewProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  ordered: NumberedStop[];
  step: NextStep;
  year: number;
  dialogs: LoadDialogs;
  stopEditors: StopEditors;
  canShareTracking: boolean;
};

/**
 * The load at a glance, exactly the window on a wide screen: the stops, the
 * live map and the facts side by side, each scrolling in its own column. A
 * narrower one puts the map above the stops and the facts, and a narrow one
 * stacks all three.
 */
export function LoadOverview({
  delivery,
  organizationId,
  ordered,
  step,
  year,
  dialogs,
  stopEditors,
  canShareTracking,
}: LoadOverviewProps) {
  return (
    <div className="@container/load flex min-h-0 flex-1 flex-col">
      {/* Three columns fit the window; fewer scroll under the header. */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-5 @max-[60rem]/load:lg:overflow-y-auto @[48rem]/load:grid-cols-[minmax(0,1fr)_21.5rem] @[60rem]/load:grid-cols-[21rem_minmax(0,1fr)_18.5rem] @[60rem]/load:lg:grid-rows-[minmax(0,1fr)] @[80rem]/load:grid-cols-[26rem_minmax(0,1fr)_22.5rem]">
        <div className="h-72 min-h-0 @[48rem]/load:col-span-2 @[60rem]/load:col-span-1 @[60rem]/load:col-start-2 @[60rem]/load:row-start-1 @[60rem]/load:lg:h-auto">
          <DeliveryTrackingCard
            delivery={delivery}
            organizationId={organizationId}
          />
        </div>
        <div className="flex min-h-0 flex-col @[60rem]/load:col-start-1 @[60rem]/load:row-start-1">
          <LoadStopsCard
            delivery={delivery}
            editors={stopEditors}
            ordered={ordered}
            organizationId={organizationId}
            step={step}
            year={year}
          />
        </div>
        <div className="min-h-0 @[60rem]/load:col-start-3 @[60rem]/load:row-start-1">
          <DeliveryFacts
            canShareTracking={canShareTracking}
            delivery={delivery}
            dialogs={dialogs}
            organizationId={organizationId}
          />
        </div>
      </div>
    </div>
  );
}
