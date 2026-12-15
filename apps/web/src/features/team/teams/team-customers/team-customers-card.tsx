import { useMutationState, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CircleMinus, ExternalLink, Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { FactsEmpty } from "@/components/app/facts-panel";
import { SectionCard, SectionCardAction } from "@/components/app/section-card";
import { useDialogState } from "@/components/app/use-dialog-state";
import { DataTableError } from "@/components/table/data-table-error";
import { RowMoreMenu } from "@/components/table/row-more-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import type { TeamCustomer } from "../team-detail/team-detail.types";
import { teamsKeys, teamsQueries } from "../teams.queries";
import { AddTeamCustomersDialog } from "./add-team-customers-dialog";
import { RemoveTeamCustomerDialog } from "./remove-team-customer-dialog";
import { useRemoveTeamCustomer } from "./remove-team-customer.mutation";

type TeamCustomersCardProps = {
  organizationId: string;
  team: { id: string; name: string };
  /** Members this team limits; with none, removing a customer hides nothing. */
  limitedMemberCount: number;
  canManage: boolean;
};

const pendingVariablesSchema = z.object({ customerId: z.string() });

/** The customers the team's members see, each with its open loads. */
export function TeamCustomersCard({
  organizationId,
  team,
  limitedMemberCount,
  canManage,
}: TeamCustomersCardProps) {
  const [adding, setAdding] = useState(false);
  const remove = useRemoveTeamCustomer(organizationId);

  // Asked first only when the team limits someone; kept while it closes.
  const confirmRemove = useDialogState<TeamCustomer>();

  const { data, error, isError, isPending, refetch } = useQuery(
    teamsQueries.customers(organizationId, team.id)
  );

  const pendingIds = useMutationState({
    filters: {
      mutationKey: [...teamsKeys.organization(organizationId), "customer"],
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data
        ?.customerId,
  });

  function handleRemove(customer: TeamCustomer) {
    if (limitedMemberCount > 0) {
      confirmRemove.show(customer);

      return;
    }

    // Nobody loses it, so the toast's Undo is enough.
    remove.mutate({
      teamId: team.id,
      customerId: customer.id,
      name: customer.name,
    });
  }

  return (
    <SectionCard
      action={
        canManage ? (
          <SectionCardAction onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            Assign customers
          </SectionCardAction>
        ) : null
      }
      title={
        <>
          Customers{" "}
          {data ? (
            <span className="text-muted-foreground font-normal tabular-nums">
              {data.length}
            </span>
          ) : null}
        </>
      }
    >
      {isPending ? (
        <div className="grid gap-3">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : null}
      {isError ? (
        <DataTableError
          description="Check your connection and try loading them again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load the team's customers"
        />
      ) : null}
      {data?.length === 0 ? (
        <FactsEmpty
          detail="Assign the customers this team works."
          onAdd={canManage ? () => setAdding(true) : undefined}
          title="No customers are assigned yet"
        />
      ) : null}
      {data && data.length > 0 ? (
        <ul className="divide-border-soft grid grid-cols-[minmax(0,1fr)] divide-y">
          {data.map((customer) => (
            <TeamCustomerRow
              customer={customer}
              key={customer.id}
              onRemove={canManage ? () => handleRemove(customer) : undefined}
              pending={pendingIds.includes(customer.id)}
              teamId={team.id}
            />
          ))}
        </ul>
      ) : null}

      {canManage ? (
        <AddTeamCustomersDialog
          onOpenChange={setAdding}
          open={adding}
          organizationId={organizationId}
          team={team}
        />
      ) : null}
      {confirmRemove.payload ? (
        <RemoveTeamCustomerDialog
          customer={confirmRemove.payload}
          limitedMemberCount={limitedMemberCount}
          onOpenChange={(open) => {
            if (!open) {
              confirmRemove.hide();
            }
          }}
          open={confirmRemove.open}
          organizationId={organizationId}
          team={team}
        />
      ) : null}
    </SectionCard>
  );
}

type TeamCustomerRowProps = {
  teamId: string;
  customer: TeamCustomer;
  pending: boolean;
  /** Absent for a role that cannot change the team. */
  onRemove?: () => void;
};

function TeamCustomerRow({
  teamId,
  customer,
  pending,
  onRemove,
}: TeamCustomerRowProps) {
  const navigate = useNavigate();
  const otherTeams = customer.teams.filter(({ id }) => id !== teamId);

  return (
    <li className="group/row flex min-w-0 items-center gap-3 py-2.5">
      <Avatar shape="square">
        <AvatarFallback>{getInitials(customer.name)}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 leading-tight">
        <Link
          className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
          params={{ customerId: customer.id }}
          to="/customers/$customerId"
        >
          {customer.name}
        </Link>
        {otherTeams.length > 0 ? (
          <span className="text-muted-foreground text-meta truncate">
            Also on {otherTeams.map(({ name }) => name).join(", ")}
          </span>
        ) : null}
      </div>
      <span
        className={cn(
          "text-control shrink-0 tabular-nums",
          customer.openLoadCount === 0 && "text-subtle-foreground"
        )}
      >
        {customer.openLoadCount === 1
          ? "1 open load"
          : `${customer.openLoadCount} open loads`}
      </span>
      <RowMoreMenu
        disabled={pending}
        label={`More actions for ${customer.name}`}
      >
        <DropdownMenuItem
          onClick={() => {
            void navigate({
              params: { customerId: customer.id },
              to: "/customers/$customerId",
            });
          }}
        >
          <ExternalLink aria-hidden="true" />
          Open customer
        </DropdownMenuItem>
        {onRemove ? (
          <DropdownMenuItem onClick={onRemove} variant="destructive">
            <CircleMinus aria-hidden="true" />
            Remove from team
          </DropdownMenuItem>
        ) : null}
      </RowMoreMenu>
    </li>
  );
}
