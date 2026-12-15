import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { customersQueries } from "@/features/customers/customers.queries";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getInitials } from "@/utils/get-initials";

import { TeamPickerDialog } from "../shared/team-picker-dialog";
import { useAddTeamCustomers } from "./add-team-customers.mutation";

type AddTeamCustomersDialogProps = {
  organizationId: string;
  team: { id: string; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** One page of the search; a longer list asks for a narrower search. */
const PAGE_SIZE = 50;

export function AddTeamCustomersDialog({
  organizationId,
  team,
  open,
  onOpenChange,
}: AddTeamCustomersDialogProps) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 250);
  const add = useAddTeamCustomers(organizationId);

  const { data, error, isError, refetch } = useQuery({
    ...customersQueries.list(organizationId, {
      page: 1,
      pageSize: PAGE_SIZE,
      search: debouncedSearch || undefined,
      sort: "asc",
      status: "active",
    }),
    enabled: open,
    // The list keeps its rows while the next search loads.
    placeholderData: keepPreviousData,
  });

  const options = data?.data.map((customer) => {
    const otherTeams = customer.teams.filter(({ id }) => id !== team.id);
    const onTeam = customer.teams.length > otherTeams.length;

    // One on this team and no other says so on the right already.
    const onlyHere = onTeam ? undefined : "On no team yet";

    return {
      id: customer.id,
      name: customer.name,
      detail:
        otherTeams.length > 0
          ? `Also on ${otherTeams.map(({ name }) => name).join(", ")}`
          : onlyHere,
      lead: (
        <Avatar shape="square">
          <AvatarFallback>{getInitials(customer.name)}</AvatarFallback>
        </Avatar>
      ),
      onTeam,
    };
  });

  return (
    <TeamPickerDialog
      description="The team's members see these customers and their loads."
      error={
        isError
          ? {
              message: error.message,
              onRetry: () => {
                void refetch();
              },
            }
          : null
      }
      noun="customer"
      verb="Assign"
      onAdd={(picked) =>
        add.mutate(
          {
            teamId: team.id,
            customers: picked.map(({ id, name }) => ({ customerId: id, name })),
          },
          { onSuccess: () => onOpenChange(false) }
        )
      }
      onOpenChange={(next) => {
        // A fresh search next time; the closing list keeps its rows.
        if (next) {
          setSearch("");
        }

        onOpenChange(next);
      }}
      onSearchChange={setSearch}
      open={open}
      options={options}
      pending={add.isPending}
      search={search}
      searchPlaceholder="Search company name…"
      title={`Assign customers to ${team.name}`}
      total={data?.meta.total}
    />
  );
}
