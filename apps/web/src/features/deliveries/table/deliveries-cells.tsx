import { Link } from "@tanstack/react-router";

import { CopyButton } from "@/components/app/copy-button";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import type { DeliveryListItem } from "../deliveries.types";
import { UnreadMessagesBadge } from "../messages/unread-messages-badge";
import type { DeliveryListSearch } from "../shared/delivery-list-search";
import { deliveryStatusLabels } from "../shared/delivery-status";
import { DeliveryStatusGlyph } from "../shared/delivery-status-glyph";

/** A location older than this is "quiet" rather than live. */
const QUIET_AFTER_MS = 15 * 60_000;
/** Beyond this many stops, progress reads as a count instead of dots. */
const MAX_PROGRESS_DOTS = 6;

type LoadCellProps = {
  row: DeliveryListItem;
  search: DeliveryListSearch;
  organizationId: string;
};

/** The load number links to the delivery, keeping the list's URL state. */
export function LoadCell({ row, search, organizationId }: LoadCellProps) {
  const { loadNumber } = row;

  return (
    <div className="grid min-w-0 gap-px">
      <div className="flex min-w-0 items-center gap-1">
        <Link
          className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
          params={{ id: row.id }}
          search={search}
          to="/deliveries/$id"
        >
          {loadNumber}
        </Link>
        <span className="row-actions transition-opacity duration-100">
          <CopyButton label="load number" value={loadNumber} />
        </span>
      </div>
      <UnreadMessagesBadge
        deliveryId={row.id}
        organizationId={organizationId}
        search={search}
      />
    </div>
  );
}

type LaneCellProps = {
  row: DeliveryListItem;
  /** False where every row is the same customer's, e.g. on its own page. */
  showCustomer: boolean;
};

/** Origin → destination by city, the customer below. */
export function LaneCell({ row, showCustomer }: LaneCellProps) {
  const origin = row.origin?.city ?? row.origin?.region;
  const destination = row.destination?.city ?? row.destination?.region;

  return (
    <div className="grid min-w-0 gap-px">
      {origin || destination ? (
        <div className="flex min-w-0 items-center gap-1.5 font-medium">
          <span className="truncate">{origin ?? "—"}</span>
          <span aria-label="to" className="text-subtle-foreground shrink-0">
            →
          </span>
          <span className="truncate">{destination ?? "—"}</span>
        </div>
      ) : (
        <span className="text-subtle-foreground">No stops yet</span>
      )}
      {showCustomer ? (
        <span className="text-subtle-foreground truncate text-xs">
          {row.customer.name}
        </span>
      ) : null}
    </div>
  );
}

type StatusCellProps = { row: DeliveryListItem };

export function StatusCell({ row }: StatusCellProps) {
  const { completed, total } = row.stopProgress;

  return (
    <div className="flex items-center gap-2">
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <DeliveryStatusGlyph status={row.status} />
        {/* In a narrow table the glyph alone carries the status; its shape is distinct. */}
        <span className="sr-only @5xl:not-sr-only">
          {deliveryStatusLabels[row.status]}
        </span>
      </span>
      {total > 0 ? (
        <StopProgress
          completed={completed}
          hasNext={row.nextStop !== null}
          total={total}
        />
      ) : null}
    </div>
  );
}

type StopProgressProps = { completed: number; total: number; hasNext: boolean };

export function StopProgress({ completed, total, hasNext }: StopProgressProps) {
  const label = `${completed} of ${total} stops done`;

  if (total > MAX_PROGRESS_DOTS) {
    return (
      <span className="text-subtle-foreground text-xs" title={label}>
        {completed}/{total}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-0.75">
      <span className="sr-only">{label}</span>
      {Array.from({ length: total }, (_, index) => (
        <i
          aria-hidden="true"
          className={cn(
            "border-subtle-foreground size-1.5 rounded-full border",
            index < completed && "border-foreground bg-foreground",
            index === completed && hasNext && "border-info bg-info"
          )}
          key={index}
        />
      ))}
    </span>
  );
}

type DriverCellProps = { row: DeliveryListItem };

/** Who has the load, how fresh their location is, and the request if open. */
export function DriverCell({ row }: DriverCellProps) {
  const request = row.currentRequest;

  if (!request) {
    return <span className="text-subtle-foreground">No driver</span>;
  }

  const name = request.driverName ?? request.rosterDriverName ?? request.email;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="bg-sidebar-accent text-muted-foreground text-2xs relative inline-grid size-5 shrink-0 place-items-center rounded-full font-semibold">
        {getInitials(name)}
        <LocationFreshness tracking={row.tracking} />
      </span>
      <div className="grid min-w-0 gap-px">
        <span className="truncate">{name}</span>
        {request.state === "accepted" ? null : (
          <span
            className={cn(
              "truncate text-xs",
              request.expired
                ? "text-destructive-text"
                : "text-subtle-foreground"
            )}
          >
            {request.expired ? "Request expired" : "Awaiting reply"}
          </span>
        )}
      </div>
    </div>
  );
}

type CarrierCellProps = { row: DeliveryListItem };

/** The hired carrier; below it, whether it is still usable and the truck and trailer numbers. */
export function CarrierCell({ row }: CarrierCellProps) {
  const details = [
    row.carrier ? carrierStateLabel(row.carrier) : null,
    row.truckNumber ? `Truck ${row.truckNumber}` : null,
    row.trailerNumber ? `Trailer ${row.trailerNumber}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="grid min-w-0 gap-px">
      {row.carrier ? (
        <span className="truncate">{row.carrier.name}</span>
      ) : (
        <span className="text-subtle-foreground">No carrier</span>
      )}
      {details ? (
        <span className="text-subtle-foreground truncate text-xs">
          {details}
        </span>
      ) : null}
    </div>
  );
}

function carrierStateLabel(carrier: NonNullable<DeliveryListItem["carrier"]>) {
  if (carrier.archivedAt) {
    return "Archived";
  }

  return carrier.status === "blocked" ? "Blocked" : null;
}

type LocationFreshnessProps = { tracking: DeliveryListItem["tracking"] };

function LocationFreshness({ tracking }: LocationFreshnessProps) {
  const now = useNow(60_000);

  if (!tracking || now === null) {
    return null;
  }

  const lastAt = tracking.lastLocationAt
    ? Date.parse(tracking.lastLocationAt)
    : null;

  const quiet = lastAt === null || now - lastAt > QUIET_AFTER_MS;

  return (
    <span
      className={cn(
        "border-background absolute -right-px -bottom-px size-[7px] rounded-full border-2",
        quiet ? "bg-warning" : "bg-success"
      )}
    >
      <span className="sr-only">
        {quiet ? "Location quiet" : "Location live"}
      </span>
    </span>
  );
}

type NextStopCellProps = { stop: DeliveryListItem["nextStop"] };

export function NextStopCell({ stop }: NextStopCellProps) {
  if (!stop) {
    return <span className="text-subtle-foreground">—</span>;
  }

  const tag = `${stop.type === "pickup" ? "P" : "D"}${stop.position + 1}`;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        aria-label={`${stop.type === "pickup" ? "Pickup" : "Drop-off"}, stop ${stop.position + 1}`}
        className="border-input text-muted-foreground text-2xs shrink-0 rounded-xs border px-1 leading-4 font-medium"
      >
        {tag}
      </span>
      <span className="truncate">{stop.locationName ?? "Unnamed stop"}</span>
    </div>
  );
}
