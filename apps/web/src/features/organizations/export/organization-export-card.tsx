import { useQuery } from "@tanstack/react-query";
import { Download, FileArchive } from "lucide-react";

import { Button } from "@/components/ui/button";

import { formatOrganizationDate } from "../deletion/format-organization-date";
import { useDownloadExport } from "./download-export.mutation";
import { organizationExportQueries } from "./organization-export.queries";
import { useRequestExport } from "./request-export.mutation";

type OrganizationExportCardProps = {
  organizationId: string;
  timeZone: string;
};

/** Export the organization's records as CSV files, and download the latest. */
export function OrganizationExportCard({
  organizationId,
  timeZone,
}: OrganizationExportCardProps) {
  const latest = useQuery(organizationExportQueries.latest(organizationId));
  const requestExport = useRequestExport(organizationId);
  const download = useDownloadExport();
  const current = latest.data?.export ?? null;
  const isPending = current?.status === "pending";

  return (
    <div className="grid gap-3">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="bg-accent text-foreground/80 border-border-soft flex size-8 shrink-0 items-center justify-center rounded-md border [&_svg]:size-4"
        >
          <FileArchive />
        </span>
        <div className="grid min-w-0 gap-0.5">
          <p className="font-medium">Export everything</p>
          <p className="text-muted-foreground">
            A ZIP of CSV files with your customers, locations, contacts,
            carriers, drivers, loads, stops and accessorials. Documents and
            proof-of-delivery files are not included.
          </p>
          {current?.status === "ready" && current.expiresAt ? (
            <p>
              Your export is ready until{" "}
              {formatOrganizationDate(current.expiresAt, timeZone)}.
            </p>
          ) : null}
          {isPending ? <p>Preparing your export…</p> : null}
          {current?.status === "failed" ? (
            <p className="text-destructive-text">
              The last export failed. Try again.
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={isPending || requestExport.isPending}
          onClick={() => requestExport.mutate()}
          variant="outline"
        >
          <Download aria-hidden="true" />
          {current ? "Export again" : "Export data"}
        </Button>
        {current?.status === "ready" ? (
          <Button
            disabled={download.isPending}
            onClick={() => download.mutate(current.id)}
          >
            <Download aria-hidden="true" />
            Download
          </Button>
        ) : null}
      </div>
    </div>
  );
}
