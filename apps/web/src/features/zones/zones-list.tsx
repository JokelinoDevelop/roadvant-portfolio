import { Link } from "@tanstack/react-router";
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import { useEffect, useRef } from "react";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatTimeInZone } from "@/lib/date-formatting";
import { formatFeet } from "@/lib/distance-format";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import { zoneKindBadge, zoneKindLabel } from "./shared/zone-kinds";
import type { Zone } from "./zones.types";

const kindIconClasses: Record<Zone["kind"], string> = {
  yard: "bg-success-soft text-success-text",
  rest_area: "bg-accent text-foreground/80",
  restricted: "bg-destructive-soft text-destructive-text",
  other: "bg-accent text-foreground/80",
};

function areaSummary(zone: Zone) {
  return zone.area.kind === "circle"
    ? `Circle · ${formatFeet(zone.area.radiusMeters)} radius`
    : "Drawn area";
}

export function trucksCount(count: number) {
  return count === 1 ? "1 truck" : `${count} trucks`;
}

function notificationSummary(zone: Zone) {
  if (zone.notifyOnEnter && zone.notifyOnExit) {
    return "Tells you when a truck enters and leaves";
  }

  if (zone.notifyOnEnter) {
    return "Tells you when a truck enters";
  }

  return zone.notifyOnExit
    ? "Tells you when a truck leaves"
    : "No notifications";
}

type ZonesListProps = {
  zones: readonly Zone[];
  selectedId: string | null;
  onSelect: (zone: Zone) => void;
};

/** The company's zones as rows: what each is and its shape; one is selected. */
export function ZonesList({ zones, selectedId, onSelect }: ZonesListProps) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  // A zone picked on the map, or the one just edited, may be out of the
  // list's view; one already in view does not move.
  useEffect(() => {
    if (selectedId) {
      selectedRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId]);

  return (
    <ul aria-label="Zones" className="divide-border-soft divide-y">
      {zones.map((zone) => {
        const selected = zone.id === selectedId;

        return (
          <li key={zone.id}>
            <button
              aria-pressed={selected}
              ref={selected ? selectedRef : undefined}
              className={cn(
                "hover:bg-wash focus-visible:outline-ring relative flex w-full items-center gap-3 px-5 py-3.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2",
                selected &&
                  "bg-selected hover:bg-selected before:bg-info before:absolute before:inset-y-0 before:left-0 before:w-0.5"
              )}
              onClick={() => onSelect(zone)}
              type="button"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-md",
                  kindIconClasses[zone.kind]
                )}
              >
                <MapPin className="size-4" />
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate font-medium">{zone.name}</span>
                <span className="text-muted-foreground text-meta truncate">
                  {areaSummary(zone)}
                </span>
              </span>
              <span className="grid justify-items-end gap-1">
                <Badge variant={zoneKindBadge[zone.kind]}>
                  {zoneKindLabel(zone.kind)}
                </Badge>
                {zone.archivedAt ? null : (
                  <span
                    className={cn(
                      "text-meta font-mono",
                      zone.trucksInside.length > 0
                        ? "text-foreground font-medium"
                        : "text-subtle-foreground"
                    )}
                  >
                    {trucksCount(zone.trucksInside.length)}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type ZoneDetailsProps = {
  zone: Zone;
  canManage: boolean;
  pending: boolean;
  onEdit: (zone: Zone) => void;
  onSetArchived: (zone: Zone, archived: boolean) => void;
  onDelete: (zone: Zone) => void;
};

/** Under the list: the selected zone's shape, what it tells you, and its actions. */
export function ZoneDetails({
  zone,
  canManage,
  pending,
  onEdit,
  onSetArchived,
  onDelete,
}: ZoneDetailsProps) {
  const notifies = zone.notifyOnEnter || zone.notifyOnExit;
  const NotifyIcon = notifies ? Bell : BellOff;

  return (
    <section
      aria-label={`${zone.name} details`}
      className="bg-wash grid gap-3 rounded-b-2xl border-t px-5 pt-4 pb-5"
    >
      <h3 className="text-base font-semibold">{zone.name}</h3>
      <ul className="text-muted-foreground text-control grid gap-1.5">
        <li className="flex items-center gap-2">
          <MapPin aria-hidden="true" className="size-3.5" />
          {areaSummary(zone)}
        </li>
        <li className="flex items-center gap-2">
          <NotifyIcon aria-hidden="true" className="size-3.5" />
          {notificationSummary(zone)}
        </li>
      </ul>
      {zone.archivedAt ? null : <TrucksInside trucks={zone.trucksInside} />}
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          {zone.archivedAt ? (
            <Button
              disabled={pending}
              onClick={() => onSetArchived(zone, false)}
              variant="outline"
            >
              <ArchiveRestore aria-hidden="true" />
              Restore zone
            </Button>
          ) : (
            <Button
              disabled={pending}
              onClick={() => onEdit(zone)}
              variant="outline"
            >
              <Pencil aria-hidden="true" />
              Edit zone
            </Button>
          )}
          <DropdownMenu>
            <MoreMenuTrigger
              aria-label={`More actions for ${zone.name}`}
              disabled={pending}
            />
            <DropdownMenuContent align="start">
              {zone.archivedAt ? null : (
                <>
                  <DropdownMenuItem onClick={() => onSetArchived(zone, true)}>
                    <Archive aria-hidden="true" />
                    Archive zone
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem
                onClick={() => onDelete(zone)}
                variant="destructive"
              >
                <Trash2 aria-hidden="true" />
                Delete zone
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </section>
  );
}

type TrucksInsideProps = { trucks: Zone["trucksInside"] };

/** The trucks in the zone now: driver, truck and since when, each to its load. */
function TrucksInside({ trucks }: TrucksInsideProps) {
  const timeZone = useOrganizationTimeZone();

  if (trucks.length === 0) {
    return (
      <p className="text-muted-foreground text-control">
        No tracked truck is inside right now.
      </p>
    );
  }

  return (
    <ul aria-label="Trucks inside now" className="grid gap-1">
      {trucks.map((truck) => (
        <li key={truck.deliveryId}>
          <Link
            className="hover:bg-card focus-visible:outline-ring -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1.5 focus-visible:outline-2"
            params={{ id: truck.deliveryId }}
            to="/deliveries/$id"
          >
            <Avatar size="sm">
              <AvatarFallback>
                {getInitials(truck.driverName ?? truck.loadNumber)}
              </AvatarFallback>
            </Avatar>
            <span className="grid min-w-0 flex-1">
              <span className="truncate font-medium">
                {truck.driverName ?? "Unnamed driver"}
              </span>
              <span className="text-muted-foreground text-meta truncate">
                {[truck.truckNumber, truck.loadNumber]
                  .filter(Boolean)
                  .join(" · ")}{" "}
                · inside since {formatTimeInZone(truck.enteredAt, timeZone)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
