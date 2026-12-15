import { useMutationState } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Archive,
  ArchiveRestore,
  Ban,
  CircleCheck,
  ExternalLink,
  Pencil,
} from "lucide-react";
import { z } from "zod";

import { RowMoreMenu } from "@/components/table/row-more-menu";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { carriersKeys } from "../carriers.queries";
import type { CarrierListItem } from "../carriers.types";
import { useShowCarrierRowDialog } from "./carriers-row-dialogs";
import type { CarrierRowDialog } from "./carriers-row-dialogs";

const pendingVariablesSchema = z.object({ carrierId: z.string() });

type CarriersRowActionsProps = {
  organizationId: string;
  carrier: CarrierListItem;
};

/**
 * The carrier page's actions behind the row's More: open, edit, block and
 * archive, each write confirmed in its dialog and shown only to roles that
 * may take it. The table's `CarriersRowDialogsProvider` holds the dialogs.
 */
export function CarriersRowActions({
  organizationId,
  carrier,
}: CarriersRowActionsProps) {
  const navigate = useNavigate();
  const showDialog = useShowCarrierRowDialog();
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

  function open(dialog: CarrierRowDialog) {
    showDialog({ carrier, dialog });
  }

  return (
    <RowMoreMenu disabled={pending} label={`More actions for ${carrier.name}`}>
      <DropdownMenuItem
        onClick={() => {
          void navigate({
            params: { carrierId: carrier.id },
            to: "/carriers/$carrierId",
          });
        }}
      >
        <ExternalLink aria-hidden="true" />
        Open carrier
      </DropdownMenuItem>
      {canEdit ? (
        <DropdownMenuItem onClick={() => open("edit")}>
          <Pencil aria-hidden="true" />
          Edit carrier
        </DropdownMenuItem>
      ) : null}
      {canEdit && carrier.status === "blocked" ? (
        <DropdownMenuItem onClick={() => open("unblock")}>
          <CircleCheck aria-hidden="true" />
          Unblock carrier
        </DropdownMenuItem>
      ) : null}
      {canEdit && carrier.status !== "blocked" ? (
        <DropdownMenuItem onClick={() => open("block")}>
          <Ban aria-hidden="true" />
          Block carrier
        </DropdownMenuItem>
      ) : null}
      {canArchive ? <DropdownMenuSeparator /> : null}
      {canArchive && carrier.archivedAt ? (
        <DropdownMenuItem onClick={() => open("unarchive")}>
          <ArchiveRestore aria-hidden="true" />
          Unarchive carrier
        </DropdownMenuItem>
      ) : null}
      {canArchive && !carrier.archivedAt ? (
        <DropdownMenuItem onClick={() => open("archive")} variant="destructive">
          <Archive aria-hidden="true" />
          Archive carrier
        </DropdownMenuItem>
      ) : null}
    </RowMoreMenu>
  );
}
