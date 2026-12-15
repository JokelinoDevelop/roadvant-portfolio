import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { useState } from "react";

import { RowMoreMenu } from "@/components/table/row-more-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { getInitials } from "@/utils/get-initials";

import type { CarrierDriver } from "../carriers.types";
import { useArchiveCarrierDriver } from "./archive-carrier-driver/archive-carrier-driver.mutation";
import { EditCarrierDriverDialog } from "./edit-carrier-driver/edit-carrier-driver-dialog";
import { useUnarchiveCarrierDriver } from "./unarchive-carrier-driver/unarchive-carrier-driver.mutation";

type CarrierDriverRowProps = {
  organizationId: string;
  driver: CarrierDriver;
  /** A write on this driver is in flight. */
  pending: boolean;
};

/** One address-book entry. Archiving is reversible, so it needs no confirmation. */
export function CarrierDriverRow({
  organizationId,
  driver,
  pending,
}: CarrierDriverRowProps) {
  const [editing, setEditing] = useState(false);
  const canEditDrivers = useOrganizationPermission({ carrier: ["update"] });
  const archive = useArchiveCarrierDriver(organizationId, driver.carrierId);
  const unarchive = useUnarchiveCarrierDriver(organizationId, driver.carrierId);

  return (
    <li className="group/row flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <Avatar>
        <AvatarFallback>{getInitials(driver.name)}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-px">
        <span className="truncate font-medium">{driver.name}</span>
        <span className="text-muted-foreground text-meta truncate">
          {driver.archivedAt ? "Archived · " : null}
          {driver.email}
          {driver.phone ? ` · ${driver.phone}` : null}
        </span>
      </div>
      {canEditDrivers ? (
        <RowMoreMenu
          disabled={pending}
          label={`More actions for ${driver.name}`}
        >
          <DropdownMenuItem onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Edit driver
          </DropdownMenuItem>
          {driver.archivedAt ? (
            <DropdownMenuItem
              onClick={() => unarchive.mutate({ driverId: driver.id })}
            >
              <ArchiveRestore aria-hidden="true" />
              Unarchive driver
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={() => archive.mutate({ driverId: driver.id })}
              variant="destructive"
            >
              <Archive aria-hidden="true" />
              Archive driver
            </DropdownMenuItem>
          )}
        </RowMoreMenu>
      ) : null}
      <EditCarrierDriverDialog
        driver={driver}
        onOpenChange={setEditing}
        open={editing}
        organizationId={organizationId}
      />
    </li>
  );
}
