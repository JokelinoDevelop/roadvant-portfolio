import type { AnalyticsCustomerRow } from "../analytics.types";
import {
  customerColumns,
  customerColumnsWithMargin,
} from "./analytics-columns";
import { AnalyticsTable } from "./analytics-table";

type AnalyticsCustomerTableProps = {
  customers: AnalyticsCustomerRow[] | undefined;
  /** Whether the report carries carrier pay, so margins can be shown. */
  showMargin: boolean;
};

export function AnalyticsCustomerTable({
  customers,
  showMargin,
}: AnalyticsCustomerTableProps) {
  return (
    <AnalyticsTable
      columns={showMargin ? customerColumnsWithMargin : customerColumns}
      data={customers ?? []}
      emptyMessage="No completed loads in this range."
      initialSorting={[{ id: "completed", desc: true }]}
      loading={customers === undefined}
    />
  );
}
