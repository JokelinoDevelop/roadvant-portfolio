import { TriangleAlert } from "lucide-react";
import { useId, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { Organization } from "../organizations.types";
import { useDeleteOrganization } from "./delete-organization.mutation";

type DeleteOrganizationDialogProps = {
  organization: Pick<Organization, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After the delete, e.g. to leave the organization's own page. */
  onDeleted?: () => void;
};

/**
 * A platform admin's delete: members lose access at once and the data is
 * erased in the background, so it asks for the organization's name first.
 */
export function DeleteOrganizationDialog({
  organization,
  open,
  onOpenChange,
  onDeleted,
}: DeleteOrganizationDialogProps) {
  const { mutate, isPending } = useDeleteOrganization();

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        {/* Inside the content, so the typed name is gone on the next open. */}
        <DeleteOrganizationConfirmation
          isPending={isPending}
          onConfirm={handleDelete}
          organizationName={organization.name}
        />
      </AlertDialogContent>
    </AlertDialog>
  );

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) {
      return;
    }

    onOpenChange(nextOpen);
  }

  function handleDelete() {
    mutate(
      { name: organization.name, organizationId: organization.id },
      {
        onSuccess: () => {
          onOpenChange(false);
          onDeleted?.();
        },
      }
    );
  }
}

type DeleteOrganizationConfirmationProps = {
  organizationName: string;
  isPending: boolean;
  onConfirm: () => void;
};

function DeleteOrganizationConfirmation({
  organizationName,
  isPending,
  onConfirm,
}: DeleteOrganizationConfirmationProps) {
  const [typedName, setTypedName] = useState("");
  const inputId = useId();

  const confirmed = typedName.trim() === organizationName.trim();

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogMedia>
          <TriangleAlert className="text-destructive" />
        </AlertDialogMedia>
        <AlertDialogTitle>Delete {organizationName}?</AlertDialogTitle>
        <AlertDialogDescription>
          Its members lose access right away. Every load, customer, carrier and
          document is then erased in the background, along with memberships and
          pending invitations. This cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="grid gap-2">
        <Label htmlFor={inputId}>Type {organizationName} to confirm</Label>
        <Input
          autoComplete="off"
          id={inputId}
          onChange={(event) => setTypedName(event.target.value)}
          value={typedName}
        />
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
        <AlertDialogAction
          disabled={isPending || !confirmed}
          onClick={onConfirm}
          variant="destructive"
        >
          {isPending ? "Deleting…" : "Delete organization"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
