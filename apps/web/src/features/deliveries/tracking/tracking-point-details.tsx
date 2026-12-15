import { X } from "lucide-react";

import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatPreciseTimeInZone } from "@/lib/date-formatting";

import type { TrackingPoint } from "./tracking-paths";
import type { TrackingSession } from "./tracking-session-list";

type TrackingPointDetailsProps = {
  point: TrackingPoint;
  /** The tracking the location belongs to, which names the driver. */
  session: TrackingSession | undefined;
  onClose: () => void;
};

/**
 * One saved location, picked on the map: when the phone saved it, whose
 * phone, and how exact it was. It is never presented as a live position.
 */
export function TrackingPointDetails({
  point,
  session,
  onClose,
}: TrackingPointDetailsProps) {
  const timeZone = useOrganizationTimeZone();

  return (
    <div className="flex items-start justify-between gap-3">
      <dl
        aria-label="Selected location"
        className="grid min-w-0 gap-x-6 gap-y-2 text-sm sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground text-xs">Saved at</dt>
          <dd className="font-medium">
            <time dateTime={point.capturedAt}>
              {formatPreciseTimeInZone(point.capturedAt, timeZone)}
            </time>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Driver</dt>
          <dd className="wrap-break-word">
            {session?.driver.name ?? "Unknown driver"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Accuracy</dt>
          <dd>
            {point.accuracy === null
              ? "Not reported"
              : `Within ${Math.round(point.accuracy)} m`}
          </dd>
        </div>
      </dl>
      <button
        aria-label="Close the location"
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/40 -m-1 rounded-sm p-1 outline-none focus-visible:ring-2"
        onClick={onClose}
        type="button"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
