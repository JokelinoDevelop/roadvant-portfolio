import { useQuery } from "@tanstack/react-query";

import { DataTableError } from "@/components/table/data-table-error";

import { teamQueries } from "../team.queries";
import { PendingInvitationsTable } from "./pending-invitations-table";

type PendingInvitationsCardProps = {
  organizationId: string;
};

export function PendingInvitationsCard({
  organizationId,
}: PendingInvitationsCardProps) {
  const invitationsQuery = useQuery(
    teamQueries.listInvitationsOfActiveOrg(organizationId)
  );

  if (invitationsQuery.isError) {
    return (
      <DataTableError
        description="Something went wrong while loading pending invitations."
        error={invitationsQuery.error}
        onRetry={() => invitationsQuery.refetch()}
        title="Couldn't load invitations"
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-col">
      <PendingInvitationsTable
        invitations={invitationsQuery.data ?? []}
        loading={invitationsQuery.isPending}
        organizationId={organizationId}
      />
    </div>
  );
}
