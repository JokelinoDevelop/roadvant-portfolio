import type { AnalyticsDriverRow } from "../analytics.types";
import { driverColumns } from "./analytics-columns";
import { AnalyticsTable } from "./analytics-table";

type AnalyticsDriverTableProps = {
  drivers: AnalyticsDriverRow[] | undefined;
};

export function AnalyticsDriverTable({ drivers }: AnalyticsDriverTableProps) {
  return (
    <AnalyticsTable
      columns={driverColumns}
      data={drivers ?? []}
      emptyMessage="No completed loads with an assigned driver in this range."
      initialSorting={[{ id: "completed", desc: true }]}
      loading={drivers === undefined}
    />
  );
}
