import type { AnalyticsCarrierRow } from "../analytics.types";
import { carrierColumns, carrierColumnsWithMargin } from "./analytics-columns";
import { AnalyticsTable } from "./analytics-table";

type AnalyticsCarrierTableProps = {
  carriers: AnalyticsCarrierRow[] | undefined;
  /** Whether the report carries carrier pay, so margins can be shown. */
  showMargin: boolean;
};

export function AnalyticsCarrierTable({
  carriers,
  showMargin,
}: AnalyticsCarrierTableProps) {
  return (
    <AnalyticsTable
      columns={showMargin ? carrierColumnsWithMargin : carrierColumns}
      data={carriers ?? []}
      emptyMessage="No completed loads with a carrier in this range."
      initialSorting={[{ id: "completed", desc: true }]}
      loading={carriers === undefined}
    />
  );
}
