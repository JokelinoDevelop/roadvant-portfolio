import {
  Archive,
  ArchiveRestore,
  Clock,
  Globe,
  Hourglass,
  MapPin,
  Pencil,
  Radius,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

import { LocationGeocodeChip } from "@/components/app/location-geocode-chip";
import { RowMoreMenu } from "@/components/table/row-more-menu";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { formatTimeZoneLabel } from "@/lib/time-zone-name";

import type { CustomerLocation } from "../customers.types";
import { useArchiveCustomerLocation } from "./archive-customer-location/archive-customer-location.mutation";
import { EditCustomerLocationDialog } from "./edit-customer-location/edit-customer-location-dialog";
import type { CustomerLocationFormSection } from "./shared/customer-location-form";
import { formatLocationAddress } from "./shared/format-location-address";
import { waitTimeLabel } from "./shared/wait-time";
import type { WaitTime } from "./shared/wait-time";
import { useUnarchiveCustomerLocation } from "./unarchive-customer-location/unarchive-customer-location.mutation";

type CustomerLocationRowProps = {
  organizationId: string;
  location: CustomerLocation;
  /** A write on this location is in flight. */
  pending: boolean;
};

/**
 * One saved place. Its menu edits one part at a time, each in a small
 * dialog. Archiving is reversible, so it needs no confirmation.
 */
export function CustomerLocationRow({
  organizationId,
  location,
  pending,
}: CustomerLocationRowProps) {
  // The part being edited; each has its own small dialog.
  const [editing, setEditing] = useState<CustomerLocationFormSection | null>(
    null
  );

  // Kept while the dialog closes, so its title does not change on the way out.
  const [lastEdited, setLastEdited] =
    useState<CustomerLocationFormSection>("address");

  function edit(section: CustomerLocationFormSection) {
    setLastEdited(section);
    setEditing(section);
  }

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  const archive = useArchiveCustomerLocation(
    organizationId,
    location.customerId
  );

  const unarchive = useUnarchiveCustomerLocation(
    organizationId,
    location.customerId
  );

  return (
    <li className="group/row flex items-start gap-3 py-3.5 first:pt-0 last:pb-0">
      <span
        aria-hidden="true"
        className="bg-accent text-foreground/80 ring-border-soft mt-0.5 hidden size-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset sm:flex [&_svg]:size-3.5"
      >
        <MapPin />
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 truncate font-medium">{location.name}</span>
          {location.archivedAt ? (
            <Badge variant="outline-muted">Archived</Badge>
          ) : null}
          <LocationGeocodeChip location={location} />
        </span>
        <span className="text-muted-foreground text-sm wrap-break-word">
          {formatLocationAddress(location)}
        </span>
        <span className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <LocationDetail icon={<Globe />}>
            {formatTimeZoneLabel(location.timeZone)}
          </LocationDetail>
          {location.receivingHours ? (
            <LocationDetail icon={<Clock />}>
              {location.receivingHours}
            </LocationDetail>
          ) : null}
          {location.dockNotes ? (
            <LocationDetail icon={<MapPin />}>
              {location.dockNotes}
            </LocationDetail>
          ) : null}
          <WaitTimeDetail
            label="Pickups"
            waitTime={location.waitTimes.pickup}
          />
          <WaitTimeDetail
            label="Drop-offs"
            waitTime={location.waitTimes.dropoff}
          />
        </span>
      </div>
      {canManageCustomers ? (
        <RowMoreMenu
          contentClassName="w-56"
          disabled={pending}
          label={`More actions for ${location.name}`}
        >
          <DropdownMenuItem onClick={() => edit("address")}>
            <Pencil aria-hidden="true" />
            Edit place
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => edit("hours")}>
            <Clock aria-hidden="true" />
            Hours and dock notes
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => edit("arrival")}>
            <Radius aria-hidden="true" />
            Arrival area
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {location.archivedAt ? (
            <DropdownMenuItem
              onClick={() => unarchive.mutate({ locationId: location.id })}
            >
              <ArchiveRestore aria-hidden="true" />
              Unarchive place
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={() => archive.mutate({ locationId: location.id })}
              variant="destructive"
            >
              <Archive aria-hidden="true" />
              Archive place
            </DropdownMenuItem>
          )}
        </RowMoreMenu>
      ) : null}
      <EditCustomerLocationDialog
        location={location}
        onOpenChange={(next) => {
          if (!next) {
            setEditing(null);
          }
        }}
        open={editing !== null}
        organizationId={organizationId}
        section={lastEdited}
      />
    </li>
  );
}

type LocationDetailProps = { icon: ReactNode; children: ReactNode };

/** One secondary fact about the facility, led by an icon. */
function LocationDetail({ icon, children }: LocationDetailProps) {
  return (
    <span className="flex min-w-0 items-start gap-1.5 [&>svg]:mt-0.5 [&>svg]:size-3 [&>svg]:shrink-0">
      {icon}
      <span className="min-w-0 wrap-break-word whitespace-pre-line">
        {children}
      </span>
    </span>
  );
}

type WaitTimeDetailProps = { label: string; waitTime: WaitTime | null };

/** "Pickups: usually 2 h 40 min (18 visits)"; nothing below three visits. */
function WaitTimeDetail({ label, waitTime }: WaitTimeDetailProps) {
  const text = waitTimeLabel(waitTime);

  return text ? (
    <LocationDetail icon={<Hourglass />}>
      {label}: {text.charAt(0).toLowerCase()}
      {text.slice(1)}
    </LocationDetail>
  ) : null;
}
