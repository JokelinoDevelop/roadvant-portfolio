import { useMutationState } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Ban,
  CircleCheck,
  Pencil,
} from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { ArchiveCarrierDialog } from "../archive-carrier/archive-carrier-dialog";
import { BlockCarrierDialog } from "../block-carrier/block-carrier-dialog";
import { carriersKeys } from "../carriers.queries";
import type { Carrier } from "../carriers.types";
import { EditCarrierDialog } from "../edit-carrier/edit-carrier-dialog";
import { UnarchiveCarrierDialog } from "../unarchive-carrier/unarchive-carrier-dialog";
import { UnblockCarrierDialog } from "../unblock-carrier/unblock-carrier-dialog";

const pendingVariablesSchema = z.object({ carrierId: z.string() });

type CarrierDialog = "edit" | "block" | "unblock" | "archive" | "unarchive";

type CarrierDetailActionsProps = {
  organizationId: string;
  carrier: Carrier;
};

/** Edit, then blocking and archiving behind More, each confirmed in its own dialog. */
export function CarrierDetailActions({
  organizationId,
  carrier,
}: CarrierDetailActionsProps) {
  const [activeDialog, setActiveDialog] = useState<CarrierDialog | null>(null);
  const canEdit = useOrganizationPermission({ carrier: ["update"] });
  const canArchive = useOrganizationPermission({ carrier: ["archive"] });

  const pendingIds = useMutationState({
    filters: {
      mutationKey: carriersKeys.writes(organizationId),
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data
        ?.carrierId,
  });

  const pending = pendingIds.includes(carrier.id);

  function dialogProps(dialog: CarrierDialog) {
    return {
      organizationId,
      carrier,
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
      {canEdit || canArchive ? (
        <DropdownMenu>
          <MoreMenuTrigger
            aria-label="More carrier actions"
            disabled={pending}
          />
          <DropdownMenuContent align="end" className="w-52">
            {canEdit && carrier.status === "blocked" ? (
              <DropdownMenuItem onClick={() => setActiveDialog("unblock")}>
                <CircleCheck aria-hidden="true" />
                Unblock carrier
              </DropdownMenuItem>
            ) : null}
            {canEdit && carrier.status !== "blocked" ? (
              <DropdownMenuItem onClick={() => setActiveDialog("block")}>
                <Ban aria-hidden="true" />
                Block carrier
              </DropdownMenuItem>
            ) : null}
            {canEdit && canArchive ? <DropdownMenuSeparator /> : null}
            {canArchive && carrier.archivedAt ? (
              <DropdownMenuItem onClick={() => setActiveDialog("unarchive")}>
                <ArchiveRestore aria-hidden="true" />
                Unarchive carrier
              </DropdownMenuItem>
            ) : null}
            {canArchive && !carrier.archivedAt ? (
              <DropdownMenuItem
                onClick={() => setActiveDialog("archive")}
                variant="destructive"
              >
                <Archive aria-hidden="true" />
                Archive carrier
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <EditCarrierDialog {...dialogProps("edit")} />
      <BlockCarrierDialog {...dialogProps("block")} />
      <UnblockCarrierDialog {...dialogProps("unblock")} />
      <ArchiveCarrierDialog {...dialogProps("archive")} />
      <UnarchiveCarrierDialog {...dialogProps("unarchive")} />
    </>
  );
}
