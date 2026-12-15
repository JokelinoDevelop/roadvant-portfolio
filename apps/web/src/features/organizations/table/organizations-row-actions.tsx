import { useNavigate } from "@tanstack/react-router";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { RowMoreMenu } from "@/components/table/row-more-menu";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { DeleteOrganizationDialog } from "../delete-organization/delete-organization-dialog";
import { EditOrganizationDialog } from "../edit-organization/edit-organization-dialog";
import type { Organization } from "../organizations.types";

type OrganizationsRowActionsProps = {
  organization: Organization;
};

/** Open, edit and delete behind the row's More, each write in its dialog. */
export function OrganizationsRowActions({
  organization,
}: OrganizationsRowActionsProps) {
  const navigate = useNavigate();

  const [activeDialog, setActiveDialog] = useState<"edit" | "delete" | null>(
    null
  );

  return (
    <>
      <RowMoreMenu label={`More actions for ${organization.name}`}>
        <DropdownMenuItem
          onClick={() => {
            void navigate({
              params: { organizationId: organization.id },
              to: "/organizations/$organizationId",
            });
          }}
        >
          <ExternalLink aria-hidden="true" />
          Open organization
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setActiveDialog("edit")}>
          <Pencil aria-hidden="true" />
          Edit organization
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => setActiveDialog("delete")}
          variant="destructive"
        >
          <Trash2 aria-hidden="true" />
          Delete organization
        </DropdownMenuItem>
      </RowMoreMenu>

      <EditOrganizationDialog
        onOpenChange={(open) => setActiveDialog(open ? "edit" : null)}
        open={activeDialog === "edit"}
        organization={organization}
      />

      <DeleteOrganizationDialog
        onOpenChange={(open) => setActiveDialog(open ? "delete" : null)}
        open={activeDialog === "delete"}
        organization={organization}
      />
    </>
  );
}
