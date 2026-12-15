import type { AnalyticsLaneRow } from "../analytics.types";
import { laneColumns, laneColumnsWithMargin } from "./analytics-columns";
import { AnalyticsTable } from "./analytics-table";

type AnalyticsLaneTableProps = {
  lanes: AnalyticsLaneRow[] | undefined;
  /** Whether the report carries carrier pay, so margins can be shown. */
  showMargin: boolean;
};

/** From the first pickup's city to the last drop-off's, the busiest first. */
export function AnalyticsLaneTable({
  lanes,
  showMargin,
}: AnalyticsLaneTableProps) {
  return (
    <AnalyticsTable
      columns={showMargin ? laneColumnsWithMargin : laneColumns}
      data={lanes ?? []}
      emptyMessage="No completed loads with a city at both ends in this range."
      initialSorting={[{ id: "completed", desc: true }]}
      loading={lanes === undefined}
    />
  );
}
