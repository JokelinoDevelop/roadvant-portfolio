import { customerAccessDetails } from "@roadvant/shared/teams";
import { formatDistanceToNow } from "date-fns";
import { Send, X } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatDateTimeInZone } from "@/lib/date-formatting";

import { teamMemberRoleLabels } from "../members/team-member-role";
import type { TeamInvitation } from "../team.types";
import { CancelInvitationDialog } from "./cancel-invitation-dialog";
import { ResendInvitationDialog } from "./resend-invitation-dialog";

type PendingInvitationsTableProps = {
  invitations: TeamInvitation[];
  loading: boolean;
  organizationId: string;
};

export function PendingInvitationsTable({
  invitations,
  loading,
  organizationId,
}: PendingInvitationsTableProps) {
  if (loading) {
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invitee</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead className="w-44 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <InvitationTableSkeleton />
        </TableBody>
      </Table>
    );
  }

  if (!invitations.length) {
    return (
      <EmptyState
        description="New invitations appear here until they are accepted."
        illustration="no-requests"
        title="No pending invitations"
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Invitee</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Expires</TableHead>
          <TableHead className="w-44 text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invitations.map((invitation) => (
          <InvitationRow
            invitation={invitation}
            key={invitation.id}
            organizationId={organizationId}
          />
        ))}
      </TableBody>
    </Table>
  );
}

type InvitationRowProps = {
  invitation: TeamInvitation;
  organizationId: string;
};

function InvitationRow({ invitation, organizationId }: InvitationRowProps) {
  const [isResendOpen, setIsResendOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const timeZone = useOrganizationTimeZone();

  // Frozen at mount so expiry styling never flickers between renders.
  // oxlint-disable-next-line react/hook-use-state
  const [now] = useState(() => Date.now());
  const expiresAt = new Date(invitation.expiresAt);
  const expired = expiresAt.getTime() <= now;
  const expiringSoon = !expired && expiresAt.getTime() - now < 3 * 86_400_000;

  let status: ReactNode;

  if (expired) {
    status = (
      <Badge
        title={formatDateTimeInZone(expiresAt, timeZone)}
        variant="destructive"
      >
        Expired
      </Badge>
    );
  } else {
    status = (
      <span
        className="text-muted-foreground tabular-nums"
        title={formatDateTimeInZone(expiresAt, timeZone)}
      >
        {formatDistanceToNow(expiresAt, { addSuffix: true })}
      </span>
    );

    if (expiringSoon) {
      status = (
        <Badge
          title={formatDateTimeInZone(expiresAt, timeZone)}
          variant="destructive"
        >
          {formatDistanceToNow(expiresAt, { addSuffix: true })}
        </Badge>
      );
    }
  }

  return (
    <TableRow key={invitation.id}>
      <TableCell>
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{invitation.email}</span>
          <span
            className="text-muted-foreground truncate text-xs"
            title={formatDateTimeInZone(invitation.createdAt, timeZone)}
          >
            Invited{" "}
            {formatDistanceToNow(new Date(invitation.createdAt), {
              addSuffix: true,
            })}
          </span>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex flex-col items-start gap-1">
          <Badge variant="outline-muted">
            {teamMemberRoleLabels[invitation.role]}
          </Badge>
          {invitation.customerAccess ? (
            <span className="text-muted-foreground text-xs">
              {customerAccessDetails[invitation.customerAccess].label}
              {invitation.teams.length > 0
                ? ` · ${invitation.teams.map((team) => team.name).join(", ")}`
                : ""}
            </span>
          ) : null}
        </div>
      </TableCell>
      <TableCell>{status}</TableCell>
      <TableCell>
        <div className="flex justify-end gap-1.5">
          <Button
            aria-label={`Resend invitation to ${invitation.email}`}
            onClick={() => setIsResendOpen(true)}
            size="xs"
            variant="outline"
          >
            <Send aria-hidden="true" />
            Resend
          </Button>
          <Button
            aria-label={`Cancel invitation to ${invitation.email}`}
            onClick={() => setIsCancelOpen(true)}
            size="xs"
            variant="outline"
          >
            <X aria-hidden="true" />
            Cancel
          </Button>
        </div>
      </TableCell>

      <ResendInvitationDialog
        expired={expired}
        invitation={invitation}
        onOpenChange={setIsResendOpen}
        open={isResendOpen}
        organizationId={organizationId}
      />

      <CancelInvitationDialog
        invitation={invitation}
        onOpenChange={setIsCancelOpen}
        open={isCancelOpen}
        organizationId={organizationId}
      />
    </TableRow>
  );
}

function InvitationTableSkeleton() {
  return Array.from({ length: 3 }, (_, index) => (
    <TableRow key={index}>
      <TableCell>
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-16" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className="ml-auto size-7 w-14" />
      </TableCell>
    </TableRow>
  ));
}
