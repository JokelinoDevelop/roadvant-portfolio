import { useQuery } from "@tanstack/react-query";

import { KpiTile, KpiTiles } from "@/components/app/kpi-tile";
import { OrganizationDate } from "@/components/app/organization-time";
import { formatMoney } from "@/lib/money";

import { carriersQueries } from "../carriers.queries";
import type { CarrierPerformance as Performance } from "../carriers.types";

const EMPTY = "—";

type CarrierPerformanceProps = {
  organizationId: string;
  carrierId: string;
};

/**
 * The carrier's numbers under its name: how it has done on the
 * organization's loads, computed live by the API.
 */
export function CarrierPerformance({
  organizationId,
  carrierId,
}: CarrierPerformanceProps) {
  const { data, isError, isPending } = useQuery(
    carriersQueries.performance(organizationId, carrierId)
  );

  if (isError) {
    return (
      <p className="text-muted-foreground px-6 py-4 text-sm" role="alert">
        Couldn&apos;t load this carrier&apos;s numbers.
      </p>
    );
  }

  return (
    <KpiTiles className="rounded-none border-0 shadow-none" columns={4}>
      <KpiTile
        detail={data ? <LoadsDetail loads={data.loads} /> : null}
        label="Loads"
        loading={isPending}
        value={data?.loads.total}
      />
      <KpiTile
        detail={data ? dwellDetail(data.pickup) : null}
        label="Pickups on time"
        loading={isPending}
        value={data ? formatPercent(data.pickup.onTimePercent) : null}
      />
      <KpiTile
        detail={data ? dwellDetail(data.dropoff) : null}
        label="Drop-offs on time"
        loading={isPending}
        value={data ? formatPercent(data.dropoff.onTimePercent) : null}
      />
      <KpiTile
        detail={data ? detentionDetail(data.detention) : null}
        label="Detention owed"
        loading={isPending}
        value={data ? detentionTotal(data.detention) : null}
      />
    </KpiTiles>
  );
}

type LoadsDetailProps = { loads: Performance["loads"] };

function LoadsDetail({ loads }: LoadsDetailProps) {
  return (
    <>
      {loads.completed} completed
      {loads.lastLoadAt ? (
        <>
          {" · last "}
          <OrganizationDate value={loads.lastLoadAt} />
        </>
      ) : null}
    </>
  );
}

/** `null` means nothing was measured, which is not the same as 0%. */
function formatPercent(value: number | null) {
  return value === null ? EMPTY : `${value}%`;
}

function dwellDetail(stops: Performance["pickup"]) {
  if (stops.averageDwellMinutes === null) {
    return "No completed stops yet";
  }

  const minutes = Math.round(stops.averageDwellMinutes);
  const hours = Math.floor(minutes / 60);
  const dwell = hours === 0 ? `${minutes}m` : `${hours}h ${minutes % 60}m`;

  return `Avg dwell ${dwell}`;
}

function detentionTotal(detention: Performance["detention"]) {
  return detention.length === 0
    ? EMPTY
    : detention
        .map((total) => formatMoney(total.amountCents, total.currency))
        .join(" + ");
}

function detentionDetail(detention: Performance["detention"]) {
  const count = detention.reduce((sum, total) => sum + total.count, 0);

  return count === 1 ? "1 charge, not waived" : `${count} charges, not waived`;
}
