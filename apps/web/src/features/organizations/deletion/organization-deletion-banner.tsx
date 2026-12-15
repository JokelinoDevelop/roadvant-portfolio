import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

import { canDeleteOrganization } from "../organization-permissions";
import { useActiveOrganization } from "../organization-picker/use-active-organization";
import { useCancelDeletion } from "./cancel-deletion.mutation";
import { formatOrganizationDate } from "./format-organization-date";

/**
 * Shown on every page while the active organization is scheduled for
 * deletion; owners can cancel from here.
 */
export function OrganizationDeletionBanner() {
  const { activeOrganization } = useActiveOrganization();
  const cancelDeletion = useCancelDeletion();

  if (!activeOrganization?.deletionScheduledFor) {
    return null;
  }

  return (
    <div
      className="bg-destructive text-destructive-foreground flex flex-wrap items-center justify-center gap-3 px-4 py-2 text-sm"
      role="alert"
    >
      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
      <span>
        {activeOrganization.name} will be deleted on{" "}
        <strong className="font-medium">
          {formatOrganizationDate(
            activeOrganization.deletionScheduledFor,
            activeOrganization.timeZone
          )}
        </strong>
        . It is read-only until then.
      </span>
      {canDeleteOrganization(activeOrganization.role) ? (
        <Button
          disabled={cancelDeletion.isPending}
          onClick={() => cancelDeletion.mutate()}
          size="sm"
          variant="secondary"
        >
          Cancel deletion
        </Button>
      ) : null}
    </div>
  );
}
