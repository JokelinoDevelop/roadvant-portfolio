import { useMutationState } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Pencil, Phone } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { cn } from "@/lib/utils";

import { ArchiveRosterDriverDialog } from "../archive-roster-driver/archive-roster-driver-dialog";
import { EditRosterDriverDialog } from "../edit-roster-driver/edit-roster-driver-dialog";
import { rosterDriversKeys } from "../roster-drivers.queries";
import type { RosterDriver } from "../roster-drivers.types";
import { UnarchiveRosterDriverDialog } from "../unarchive-roster-driver/unarchive-roster-driver-dialog";
import { OffDutyAction } from "./off-duty-action";

const pendingVariablesSchema = z.object({ rosterDriverId: z.string() });

type RosterDriverDialog = "edit" | "archive" | "unarchive";

type RosterDriverDetailActionsProps = {
  organizationId: string;
  driver: RosterDriver;
};

/**
 * Call, Edit, and archiving behind More, each write confirmed in its own
 * dialog. The facts beside the page open the same editor.
 */
export function RosterDriverDetailActions({
  organizationId,
  driver,
}: RosterDriverDetailActionsProps) {
  const [activeDialog, setActiveDialog] = useState<RosterDriverDialog | null>(
    null
  );

  const canEdit = useOrganizationPermission({ rosterDriver: ["update"] });
  const canArchive = useOrganizationPermission({ rosterDriver: ["archive"] });

  const pendingIds = useMutationState({
    filters: {
      mutationKey: rosterDriversKeys.writes(organizationId),
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data
        ?.rosterDriverId,
  });

  const pending = pendingIds.includes(driver.id);

  function dialogProps(dialog: RosterDriverDialog) {
    return {
      organizationId,
      driver,
      open: activeDialog === dialog,
      onOpenChange: (open: boolean) => {
        if (!open) {
          setActiveDialog(null);
        }
      },
    };
  }

  return (
    <>
      {driver.phone ? (
        <a
          aria-label={`Call ${driver.phone}`}
          className={cn(buttonVariants({ variant: "outline" }))}
          href={`tel:${driver.phone}`}
        >
          <Phone aria-hidden="true" />
          Call
        </a>
      ) : null}
      {canEdit ? (
        <Button
          disabled={pending}
          onClick={() => setActiveDialog("edit")}
          variant="outline"
        >
          <Pencil aria-hidden="true" />
          Edit
        </Button>
      ) : null}
      {canEdit && !driver.archivedAt ? (
        <OffDutyAction
          disabled={pending}
          driver={driver}
          organizationId={organizationId}
        />
      ) : null}
      {canArchive ? (
        <DropdownMenu>
          <MoreMenuTrigger
            aria-label="More driver actions"
            disabled={pending}
          />
          <DropdownMenuContent align="end" className="w-48">
            {driver.archivedAt ? (
              <DropdownMenuItem onClick={() => setActiveDialog("unarchive")}>
                <ArchiveRestore aria-hidden="true" />
                Unarchive driver
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onClick={() => setActiveDialog("archive")}
                variant="destructive"
              >
                <Archive aria-hidden="true" />
                Archive driver
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <EditRosterDriverDialog {...dialogProps("edit")} />
      <ArchiveRosterDriverDialog {...dialogProps("archive")} />
      <UnarchiveRosterDriverDialog {...dialogProps("unarchive")} />
    </>
  );
}
