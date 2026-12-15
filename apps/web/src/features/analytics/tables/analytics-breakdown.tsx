import type { AnalyticsReport } from "../analytics.types";
import type { AnalyticsGrouping } from "../shared/analytics-search";
import { AnalyticsCarrierTable } from "./analytics-carrier-table";
import { AnalyticsCustomerTable } from "./analytics-customer-table";
import { AnalyticsDriverTable } from "./analytics-driver-table";
import { AnalyticsLaneTable } from "./analytics-lane-table";

type AnalyticsBreakdownProps = {
  /** What the table groups the completed loads by. */
  grouping: AnalyticsGrouping;
  /** Undefined while the first report loads. */
  report: AnalyticsReport | undefined;
  /** Whether the report carries carrier pay, so margins can be shown. */
  showMargin: boolean;
};

/**
 * The range's completed loads by driver, carrier, customer or lane. Each
 * grouping is its own table, so switching starts from that table's own order.
 */
export function AnalyticsBreakdown({
  grouping,
  report,
  showMargin,
}: AnalyticsBreakdownProps) {
  switch (grouping) {
    case "driver": {
      return <AnalyticsDriverTable drivers={report?.drivers} />;
    }

    case "carrier": {
      return (
        <AnalyticsCarrierTable
          carriers={report?.carriers}
          showMargin={showMargin}
        />
      );
    }

    case "customer": {
      return (
        <AnalyticsCustomerTable
          customers={report?.customers}
          showMargin={showMargin}
        />
      );
    }

    case "lane": {
      return (
        <AnalyticsLaneTable lanes={report?.lanes} showMargin={showMargin} />
      );
    }

    default: {
      return grouping satisfies never;
    }
  }
}
