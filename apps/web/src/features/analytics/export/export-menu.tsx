import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { AnalyticsReport } from "../analytics.types";
import {
  ANALYTICS_EXPORTS,
  analyticsCsv,
  analyticsCsvFileName,
} from "./analytics-csv";
import type { AnalyticsExportId } from "./analytics-csv";

/** Saves a CSV through a temporary link; the report is already in the page. */
function download(report: AnalyticsReport, id: AnalyticsExportId) {
  const blob = new Blob([analyticsCsv(report, id)], {
    type: "text/csv;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = analyticsCsvFileName(report, id);
  link.click();
  URL.revokeObjectURL(url);
}

type ExportMenuProps = {
  /** Undefined while the report loads, which disables the menu. */
  report: AnalyticsReport | undefined;
};

/** Each table of the report as a CSV file. */
export function ExportMenu({ report }: ExportMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!report}
        render={
          <Button variant="outline">
            <Download aria-hidden="true" />
            Export
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {ANALYTICS_EXPORTS.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onClick={() => {
              if (report) {
                download(report, item.id);
              }
            }}
          >
            {item.label} (CSV)
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
