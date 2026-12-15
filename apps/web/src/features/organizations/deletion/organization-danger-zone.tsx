import { Trash2, Undo2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { useCancelDeletion } from "./cancel-deletion.mutation";
import { DeleteOrganizationDialog } from "./delete-organization-dialog";
import { formatOrganizationDate } from "./format-organization-date";

type OrganizationDangerZoneProps = {
  organization: {
    id: string;
    name: string;
    timeZone: string;
    deletionScheduledFor: string | null;
  };
};

/** Owners' deletion control: schedule it, or cancel a scheduled one. */
export function OrganizationDangerZone({
  organization,
}: OrganizationDangerZoneProps) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const cancelDeletion = useCancelDeletion();

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="grid min-w-0 flex-1 basis-80 gap-0.5">
        <p className="font-semibold">Delete this organization</p>
        {organization.deletionScheduledFor ? (
          <p className="text-muted-foreground">
            Scheduled for deletion on{" "}
            {formatOrganizationDate(
              organization.deletionScheduledFor,
              organization.timeZone
            )}
            . The organization is read-only until then.
          </p>
        ) : (
          <p className="text-muted-foreground">
            Erases the organization and all its data after 30 days, during which
            you can cancel.
          </p>
        )}
      </div>
      {organization.deletionScheduledFor ? (
        <Button
          disabled={cancelDeletion.isPending}
          onClick={() => cancelDeletion.mutate()}
          variant="outline"
        >
          <Undo2 aria-hidden="true" />
          Cancel deletion
        </Button>
      ) : (
        <Button onClick={() => setDeleteOpen(true)} variant="destructive">
          <Trash2 aria-hidden="true" />
          Delete organization
        </Button>
      )}

      <DeleteOrganizationDialog
        onOpenChange={setDeleteOpen}
        open={deleteOpen}
        organizationName={organization.name}
      />
    </div>
  );
}
