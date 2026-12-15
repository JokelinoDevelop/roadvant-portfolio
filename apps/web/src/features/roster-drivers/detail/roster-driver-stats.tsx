import { useQuery } from "@tanstack/react-query";

import { KpiTile, KpiTiles } from "@/components/app/kpi-tile";
import { OrganizationDate } from "@/components/app/organization-time";
import { formatMinutes, formatPercent } from "@/lib/metric-format";

import { rosterDriversQueries } from "../roster-drivers.queries";
import type { RosterDriverPerformance } from "../roster-drivers.types";

type RosterDriverStatsProps = {
  organizationId: string;
  rosterDriverId: string;
};

/**
 * The driver's numbers, heading their overview: loads, how many of them lately,
 * and how they have done at pickups and drop-offs, computed live by the API.
 */
export function RosterDriverStats({
  organizationId,
  rosterDriverId,
}: RosterDriverStatsProps) {
  const performance = useQuery(
    rosterDriversQueries.performance(organizationId, rosterDriverId)
  );

  if (performance.isError) {
    return (
      <p className="text-muted-foreground px-6 py-4 text-sm" role="alert">
        Couldn&apos;t load this driver&apos;s numbers.
      </p>
    );
  }

  const { data } = performance;

  return (
    <KpiTiles columns={4}>
      <KpiTile
        detail={data ? <LoadsDetail loads={data.loads} /> : null}
        label="Loads"
        loading={performance.isPending}
        value={data?.loads.total}
      />
      <KpiTile
        detail="Loads given to them"
        label="Last 30 days"
        loading={performance.isPending}
        value={data?.loads.last30Days}
      />
      <KpiTile
        detail={data ? dwellDetail(data.pickup) : null}
        label="Pickups on time"
        loading={performance.isPending}
        value={data ? formatPercent(data.pickup.onTimePercent) : null}
      />
      <KpiTile
        detail={data ? dwellDetail(data.dropoff) : null}
        label="Drop-offs on time"
        loading={performance.isPending}
        value={data ? formatPercent(data.dropoff.onTimePercent) : null}
      />
    </KpiTiles>
  );
}

type LoadsDetailProps = { loads: RosterDriverPerformance["loads"] };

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

function dwellDetail(stops: RosterDriverPerformance["pickup"]) {
  return stops.averageDwellMinutes === null
    ? "No completed stops yet"
    : `Average on site ${formatMinutes(stops.averageDwellMinutes)}`;
}
